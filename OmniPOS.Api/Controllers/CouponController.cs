using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OmniPOS.Api.Data;
using OmniPOS.Api.Middleware;
using System.Security.Cryptography;

namespace OmniPOS.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class CouponController : ControllerBase
{
    private readonly OmniDbContext _context;
    private readonly ITenantProvider _tenantProvider;

    public CouponController(OmniDbContext context, ITenantProvider tenantProvider)
    {
        _context = context;
        _tenantProvider = tenantProvider;
    }

    // ─── Admin/Owner Only Endpoints ────────────────────────────────────────────

    [HttpGet]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> GetCoupons()
    {
        var tenantId = _tenantProvider.TenantId;
        if (tenantId == null) return BadRequest("Tenant not identified");

        var coupons = await _context.DiscountCoupons
            .Where(c => c.TenantId == tenantId.Value)
            .OrderByDescending(c => c.CreatedAt)
            .ToListAsync();

        return Ok(coupons);
    }

    [HttpGet("{id}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> GetCoupon(Guid id)
    {
        var coupon = await _context.DiscountCoupons.FindAsync(id);
        if (coupon == null) return NotFound();
        return Ok(coupon);
    }

    [HttpPost]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> CreateCoupon([FromBody] CreateCouponDto dto)
    {
        var tenantId = _tenantProvider.TenantId;
        if (tenantId == null) return BadRequest("Tenant not identified");

        // Auto-generate code if not provided
        var code = string.IsNullOrWhiteSpace(dto.Code)
            ? GenerateCouponCode(dto.DiscountPercent)
            : dto.Code.ToUpper().Trim();

        // Check for duplicate code within tenant
        var exists = await _context.DiscountCoupons
            .AnyAsync(c => c.TenantId == tenantId.Value && c.Code == code);
        if (exists) return BadRequest($"A coupon with code '{code}' already exists.");

        var coupon = new DiscountCoupon
        {
            CouponId = Guid.NewGuid(),
            TenantId = tenantId.Value,
            Code = code,
            DiscountPercent = dto.DiscountPercent,
            MaxUses = dto.MaxUses > 0 ? dto.MaxUses : 1,
            IsActive = true,
            ExpiresAt = dto.ExpiresAt,
            CreatedByName = dto.CreatedByName ?? "Admin",
            Description = dto.Description ?? string.Empty,
            CreatedAt = DateTime.UtcNow
        };

        _context.DiscountCoupons.Add(coupon);
        await _context.SaveChangesAsync();

        return Ok(coupon);
    }

    [HttpPut("{id}/toggle")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> ToggleCoupon(Guid id)
    {
        var coupon = await _context.DiscountCoupons.FindAsync(id);
        if (coupon == null) return NotFound();

        coupon.IsActive = !coupon.IsActive;
        await _context.SaveChangesAsync();

        return Ok(coupon);
    }

    [HttpDelete("{id}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> DeleteCoupon(Guid id)
    {
        var coupon = await _context.DiscountCoupons.FindAsync(id);
        if (coupon == null) return NotFound();

        // Also delete related redemptions
        var redemptions = _context.CouponRedemptions
            .Where(r => r.CouponId == id);
        _context.CouponRedemptions.RemoveRange(redemptions);
        _context.DiscountCoupons.Remove(coupon);

        await _context.SaveChangesAsync();
        return Ok();
    }

    [HttpGet("{id}/redemptions")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> GetRedemptions(Guid id)
    {
        var redemptions = await _context.CouponRedemptions
            .Where(r => r.CouponId == id)
            .OrderByDescending(r => r.UsedAt)
            .ToListAsync();

        return Ok(redemptions);
    }

    // ─── Staff Endpoints (validate + redeem) ─────────────────────────────────

    [HttpPost("validate")]
    public async Task<IActionResult> ValidateCoupon([FromBody] ValidateCouponDto dto)
    {
        var tenantId = _tenantProvider.TenantId;
        if (tenantId == null) return BadRequest("Tenant not identified");
        if (string.IsNullOrWhiteSpace(dto.Code)) return BadRequest("Coupon code is required");

        var coupon = await _context.DiscountCoupons
            .FirstOrDefaultAsync(c => c.TenantId == tenantId.Value && c.Code == dto.Code.ToUpper().Trim());

        if (coupon == null) return NotFound(new { error = "Coupon not found" });
        if (!coupon.IsActive) return BadRequest(new { error = "This coupon has been deactivated" });
        if (coupon.CurrentUses >= coupon.MaxUses) return BadRequest(new { error = "This coupon has reached its usage limit" });
        if (coupon.ExpiresAt.HasValue && coupon.ExpiresAt.Value < DateTime.UtcNow) return BadRequest(new { error = "This coupon has expired" });

        // Return the coupon info (don't redeem yet — redemption happens on full order save)
        return Ok(new
        {
            couponId = coupon.CouponId,
            code = coupon.Code,
            discountPercent = coupon.DiscountPercent,
            remainingUses = coupon.MaxUses - coupon.CurrentUses,
            description = coupon.Description
        });
    }

    [HttpPost("redeem")]
    public async Task<IActionResult> RedeemCoupon([FromBody] RedeemCouponDto dto)
    {
        var tenantId = _tenantProvider.TenantId;
        if (tenantId == null) return BadRequest("Tenant not identified");

        var coupon = await _context.DiscountCoupons
            .FirstOrDefaultAsync(c => c.TenantId == tenantId.Value && c.Code == dto.Code.ToUpper().Trim());

        if (coupon == null) return NotFound(new { error = "Coupon not found" });
        if (!coupon.IsActive) return BadRequest(new { error = "Coupon is deactivated" });
        if (coupon.CurrentUses >= coupon.MaxUses) return BadRequest(new { error = "Coupon usage limit reached" });
        if (coupon.ExpiresAt.HasValue && coupon.ExpiresAt.Value < DateTime.UtcNow) return BadRequest(new { error = "Coupon has expired" });

        // Increment usage
        coupon.CurrentUses++;
        if (coupon.CurrentUses >= coupon.MaxUses) coupon.IsActive = false;

        // Record redemption
        var redemption = new CouponRedemption
        {
            RedemptionId = Guid.NewGuid(),
            TenantId = tenantId.Value,
            CouponId = coupon.CouponId,
            CouponCode = coupon.Code,
            OrderId = dto.OrderId ?? string.Empty,
            CustomerName = dto.CustomerName ?? "Walk-in",
            UsedByStaffName = dto.StaffName ?? "Unknown",
            DiscountApplied = dto.DiscountApplied,
            UsedAt = DateTime.UtcNow
        };

        _context.CouponRedemptions.Add(redemption);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Coupon redeemed successfully", redemptionId = redemption.RedemptionId });
    }

    // ─── Helpers ─────────────────────────────────────────────────────────────

    private static string GenerateCouponCode(decimal discountPercent)
    {
        var prefix = $"SAVE{(int)discountPercent}";
        var suffix = RandomNumberGenerator.GetHexString(4).ToUpper();
        return $"{prefix}-{suffix}";
    }
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

public class CreateCouponDto
{
    public string? Code { get; set; }
    public decimal DiscountPercent { get; set; }
    public int MaxUses { get; set; } = 1;
    public DateTime? ExpiresAt { get; set; }
    public string? CreatedByName { get; set; }
    public string? Description { get; set; }
}

public class ValidateCouponDto
{
    public string Code { get; set; } = string.Empty;
}

public class RedeemCouponDto
{
    public string Code { get; set; } = string.Empty;
    public string? OrderId { get; set; }
    public string? CustomerName { get; set; }
    public string? StaffName { get; set; }
    public decimal DiscountApplied { get; set; }
}
