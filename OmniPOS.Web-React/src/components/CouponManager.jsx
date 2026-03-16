import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { Tag, Plus, Trash2, ToggleLeft, ToggleRight, Eye, X, Copy, RefreshCw, AlertCircle, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const CouponManager = () => {
    const { coupons, fetchCoupons, createCoupon, toggleCoupon, deleteCoupon, user, token, currentTenantId } = useStore();

    // Form state
    const [form, setForm] = useState({
        code: '',
        discountPercent: '',
        maxUses: 1,
        expiresAt: '',
        description: ''
    });
    const [formError, setFormError] = useState('');
    const [formSuccess, setFormSuccess] = useState('');
    const [isCreating, setIsCreating] = useState(false);

    // Redemption modal state
    const [selectedCoupon, setSelectedCoupon] = useState(null);
    const [redemptions, setRedemptions] = useState([]);
    const [loadingRedemptions, setLoadingRedemptions] = useState(false);

    useEffect(() => {
        fetchCoupons();
    }, []);

    const handleCreate = async (e) => {
        e.preventDefault();
        setFormError('');
        setFormSuccess('');
        if (!form.discountPercent || parseFloat(form.discountPercent) <= 0 || parseFloat(form.discountPercent) > 100) {
            setFormError('Discount must be between 1% and 100%.');
            return;
        }
        setIsCreating(true);
        try {
            const coupon = await createCoupon({
                code: form.code.trim() || null,
                discountPercent: parseFloat(form.discountPercent),
                maxUses: parseInt(form.maxUses) || 1,
                expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
                description: form.description,
                createdByName: user?.fullName || user?.username || 'Admin'
            });
            setFormSuccess(`Coupon created: ${coupon.code}`);
            setForm({ code: '', discountPercent: '', maxUses: 1, expiresAt: '', description: '' });
        } catch (err) {
            setFormError(err.message || 'Failed to create coupon');
        } finally {
            setIsCreating(false);
        }
    };

    const handleViewRedemptions = async (coupon) => {
        setSelectedCoupon(coupon);
        setLoadingRedemptions(true);
        try {
            const tenantHeader = currentTenantId?.includes?.('tenant') ? '00000000-0000-0000-0000-000000001111' : currentTenantId;
            const res = await fetch(`/api/coupon/${coupon.couponId}/redemptions`, {
                headers: { 'Authorization': `Bearer ${token}`, 'X-Tenant-ID': tenantHeader }
            });
            if (res.ok) setRedemptions(await res.json());
        } catch (e) { setRedemptions([]); }
        setLoadingRedemptions(false);
    };

    const copyToClipboard = (text) => {
        navigator.clipboard.writeText(text);
    };

    const getStatusBadge = (coupon) => {
        if (!coupon.isActive) return <span className="px-2 py-1 rounded-full text-[9px] font-black uppercase bg-red-500/10 text-red-400 border border-red-500/20">Inactive</span>;
        if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return <span className="px-2 py-1 rounded-full text-[9px] font-black uppercase bg-orange-500/10 text-orange-400 border border-orange-500/20">Expired</span>;
        if (coupon.currentUses >= coupon.maxUses) return <span className="px-2 py-1 rounded-full text-[9px] font-black uppercase bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Exhausted</span>;
        return <span className="px-2 py-1 rounded-full text-[9px] font-black uppercase bg-green-500/10 text-green-400 border border-green-500/20">Active</span>;
    };

    return (
        <div className="p-6 max-w-6xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <Tag className="w-5 h-5 text-primary" />
                </div>
                <div>
                    <h1 className="text-2xl font-black text-text">Discount Coupons</h1>
                    <p className="text-xs text-muted font-bold uppercase tracking-widest">Admin / Owner Only</p>
                </div>
                <button onClick={fetchCoupons} className="ml-auto p-2 text-muted hover:text-primary transition-colors">
                    <RefreshCw size={16} />
                </button>
            </div>

            {/* Create Coupon Form */}
            <div className="glass-card rounded-[2rem] p-6">
                <h2 className="text-lg font-black text-text mb-4 flex items-center gap-2">
                    <Plus size={18} className="text-primary" /> Create New Coupon
                </h2>
                <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                        <label className="text-[10px] font-black text-muted uppercase tracking-widest block mb-1">Coupon Code (leave blank to auto-generate)</label>
                        <input
                            className="w-full bg-glass/20 border border-text/10 rounded-xl px-4 py-2.5 text-sm text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary uppercase"
                            placeholder="e.g. SAVE20-ABCD"
                            value={form.code}
                            onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-muted uppercase tracking-widest block mb-1">Discount % *</label>
                        <input
                            type="number" min="1" max="100" step="0.5" required
                            className="w-full bg-glass/20 border border-text/10 rounded-xl px-4 py-2.5 text-sm text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="e.g. 20"
                            value={form.discountPercent}
                            onChange={e => setForm(f => ({ ...f, discountPercent: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-muted uppercase tracking-widest block mb-1">Max Uses *</label>
                        <input
                            type="number" min="1" required
                            className="w-full bg-glass/20 border border-text/10 rounded-xl px-4 py-2.5 text-sm text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
                            value={form.maxUses}
                            onChange={e => setForm(f => ({ ...f, maxUses: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-muted uppercase tracking-widest block mb-1">Expiry Date (optional)</label>
                        <input
                            type="date"
                            className="w-full bg-glass/20 border border-text/10 rounded-xl px-4 py-2.5 text-sm text-text focus:outline-none focus:ring-1 focus:ring-primary"
                            value={form.expiresAt}
                            onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <label className="text-[10px] font-black text-muted uppercase tracking-widest block mb-1">Description / Label (optional)</label>
                        <input
                            className="w-full bg-glass/20 border border-text/10 rounded-xl px-4 py-2.5 text-sm text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="e.g. Birthday offer for VIP guests"
                            value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        />
                    </div>

                    {formError && (
                        <div className="sm:col-span-3 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold">
                            <AlertCircle size={14} /> {formError}
                        </div>
                    )}
                    {formSuccess && (
                        <div className="sm:col-span-3 flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-xl text-green-400 text-xs font-bold">
                            <CheckCircle size={14} /> {formSuccess}
                        </div>
                    )}

                    <div className="sm:col-span-3 flex justify-end">
                        <button
                            type="submit" disabled={isCreating}
                            className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-primary to-secondary text-slate-950 font-black text-sm rounded-xl hover:scale-105 transition-all disabled:opacity-50"
                        >
                            <Plus size={16} /> {isCreating ? 'Creating...' : 'Generate Coupon'}
                        </button>
                    </div>
                </form>
            </div>

            {/* Coupon List */}
            <div className="glass-card rounded-[2rem] overflow-hidden">
                <div className="p-6 border-b border-text/10">
                    <h2 className="text-lg font-black text-text">{coupons.length} Coupons</h2>
                </div>
                {coupons.length === 0 ? (
                    <div className="p-12 text-center text-muted">
                        <Tag size={40} className="mx-auto mb-3 opacity-30" />
                        <p className="font-bold">No coupons yet. Create one above.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-glass/20 text-muted text-[10px] uppercase font-black tracking-widest border-b border-text/10">
                                    <th className="px-6 py-4">Code</th>
                                    <th className="px-6 py-4">Discount</th>
                                    <th className="px-6 py-4">Uses</th>
                                    <th className="px-6 py-4">Expires</th>
                                    <th className="px-6 py-4">Description</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {coupons.map(coupon => (
                                    <tr key={coupon.couponId} className="border-b border-text/10 hover:bg-glass/20 transition-all">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono font-black text-primary">{coupon.code}</span>
                                                <button onClick={() => copyToClipboard(coupon.code)} className="text-muted hover:text-primary transition-colors" title="Copy code">
                                                    <Copy size={12} />
                                                </button>
                                            </div>
                                            <div className="text-[9px] text-muted mt-0.5">by {coupon.createdByName}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-2xl font-black text-primary">{coupon.discountPercent}%</span>
                                            <div className="text-[9px] text-muted">off total</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-1">
                                                <div className="h-2 rounded-full bg-text/10 w-20 overflow-hidden">
                                                    <div
                                                        className="h-full bg-primary rounded-full transition-all"
                                                        style={{ width: `${Math.min(100, (coupon.currentUses / coupon.maxUses) * 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-text mt-1 block">{coupon.currentUses} / {coupon.maxUses}</span>
                                        </td>
                                        <td className="px-6 py-4 text-xs text-muted font-bold">
                                            {coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString() : '∞ Never'}
                                        </td>
                                        <td className="px-6 py-4 text-xs text-muted max-w-[150px] truncate">
                                            {coupon.description || '—'}
                                        </td>
                                        <td className="px-6 py-4">{getStatusBadge(coupon)}</td>
                                        <td className="px-6 py-4 text-right space-x-1">
                                            <button
                                                onClick={() => handleViewRedemptions(coupon)}
                                                className="p-2 text-muted hover:text-primary bg-glass/20 hover:bg-primary/10 rounded-lg transition-all border border-text/10"
                                                title="View Usage History"
                                            >
                                                <Eye size={14} />
                                            </button>
                                            <button
                                                onClick={() => toggleCoupon(coupon.couponId)}
                                                className="p-2 text-muted hover:text-yellow-400 bg-glass/20 rounded-lg transition-all border border-text/10"
                                                title="Toggle Active/Inactive"
                                            >
                                                {coupon.isActive ? <ToggleRight size={14} className="text-green-400" /> : <ToggleLeft size={14} />}
                                            </button>
                                            <button
                                                onClick={() => { if (window.confirm(`Delete coupon "${coupon.code}"?`)) deleteCoupon(coupon.couponId); }}
                                                className="p-2 text-muted hover:text-red-400 bg-glass/20 hover:bg-red-400/10 rounded-lg transition-all border border-text/10"
                                                title="Delete Coupon"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Redemption History Modal */}
            <AnimatePresence>
                {selectedCoupon && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                        onClick={() => setSelectedCoupon(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                            className="glass-card rounded-[2rem] p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h2 className="text-xl font-black text-text">Usage History</h2>
                                    <p className="text-xs text-primary font-mono font-black">{selectedCoupon.code} — {selectedCoupon.discountPercent}% off</p>
                                </div>
                                <button onClick={() => setSelectedCoupon(null)} className="p-2 text-muted hover:text-text transition-colors">
                                    <X size={18} />
                                </button>
                            </div>

                            {loadingRedemptions ? (
                                <div className="text-center py-8 text-muted animate-pulse font-bold">Loading...</div>
                            ) : redemptions.length === 0 ? (
                                <div className="text-center py-8 text-muted">
                                    <Tag size={32} className="mx-auto mb-2 opacity-20" />
                                    <p className="font-bold">No redemptions yet</p>
                                </div>
                            ) : (
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="text-[10px] font-black text-muted uppercase tracking-widest border-b border-text/10">
                                            <th className="pb-3 pr-4">Date</th>
                                            <th className="pb-3 pr-4">Customer</th>
                                            <th className="pb-3 pr-4">Staff</th>
                                            <th className="pb-3 pr-4">Order</th>
                                            <th className="pb-3 text-right">Discount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {redemptions.map(r => (
                                            <tr key={r.redemptionId} className="border-b border-text/5 text-sm">
                                                <td className="py-3 pr-4 text-xs text-muted font-mono">{new Date(r.usedAt).toLocaleString()}</td>
                                                <td className="py-3 pr-4 font-bold text-text">{r.customerName}</td>
                                                <td className="py-3 pr-4 text-muted text-xs">{r.usedByStaffName}</td>
                                                <td className="py-3 pr-4 text-xs font-mono text-muted truncate max-w-[100px]">{r.orderId || '—'}</td>
                                                <td className="py-3 text-right font-black text-primary">-£{parseFloat(r.discountApplied).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default CouponManager;
