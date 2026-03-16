import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { ShoppingCart, User, Users, Mail, MapPin, Plus, Minus, CheckCircle, XCircle, ArrowRight, ArrowLeft, Phone, CreditCard, Banknote, Edit3, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const OrderEntry = () => {
    const { menuItems, tables, categories, createOrder, setView, user, completePayment, validateCoupon } = useStore();
    const [cart, setCart] = useState([]);
    const [orderType, setOrderType] = useState('Dine-in');
    const [customerInfo, setCustomerInfo] = useState({
        name: '', email: '', phone: '', tableId: '', notes: '', guestCount: 2
    });
    const [spiceModalItem, setSpiceModalItem] = useState(null);
    const [activeCategory, setActiveCategory] = useState('All');
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // Modal state for customer/table info
    const [showCustomerModal, setShowCustomerModal] = useState(false);

    // Payment Flow State
    const [paymentMode, setPaymentMode] = useState(false);
    const [createdOrderId, setCreatedOrderId] = useState(null);
    const [paymentSubMethod, setPaymentSubMethod] = useState(null);
    const [cashReceived, setCashReceived] = useState('');
    const [isProcessingPayment, setIsProcessingPayment] = useState(false);

    // Payment Adjustments State
    const [serviceChargeEnabled, setServiceChargeEnabled] = useState(false);
    const [serviceChargePercent, setServiceChargePercent] = useState(10);
    const [discountEnabled, setDiscountEnabled] = useState(false);
    const [discountType, setDiscountType] = useState('percentage'); // 'percentage' or 'amount'
    const [discountValue, setDiscountValue] = useState(0);
    const [discountReason, setDiscountReason] = useState('');

    // Coupon Redemption State
    const [couponCode, setCouponCode] = useState('');
    const [couponData, setCouponData] = useState(null); // { code, discountPercent, id }
    const [couponLoading, setCouponLoading] = useState(false);
    const [couponError, setCouponError] = useState('');

    useEffect(() => {
        const savedDraft = localStorage.getItem('omnipos_draft_cart');
        if (savedDraft) {
            try {
                const parsed = JSON.parse(savedDraft);
                if (parsed.cart?.length > 0 && window.confirm("Restore unsaved order?")) {
                    setCart(parsed.cart);
                    setCustomerInfo(parsed.customerInfo || customerInfo);
                    setOrderType(parsed.orderType || 'Dine-in');
                } else {
                    localStorage.removeItem('omnipos_draft_cart');
                }
            } catch (e) {
                localStorage.removeItem('omnipos_draft_cart');
            }
        }
    }, [customerInfo]);

    useEffect(() => {
        if (cart.length > 0 || customerInfo.name || customerInfo.phone || customerInfo.email) {
            localStorage.setItem('omnipos_draft_cart', JSON.stringify({ cart, customerInfo, orderType }));
        } else {
            localStorage.removeItem('omnipos_draft_cart');
        }
    }, [cart, customerInfo, orderType]);

    const addToCart = (item, spiceLevel = null) => {
        if (item.stock === 'Not Available') return;
        if (item.hasSpiceLevels && !spiceLevel) {
            setSpiceModalItem(item);
            return;
        }

        const cartItemId = (item.hasSpiceLevels && spiceLevel) ? `${item.id}-${spiceLevel}` : item.id;
        const existing = cart.find(i => i.cartItemId === cartItemId);

        if (existing) {
            setCart(cart.map(i => i.cartItemId === cartItemId ? { ...i, qty: i.qty + 1 } : i));
        } else {
            setCart([...cart, { ...item, cartItemId, qty: 1, spice: spiceLevel }]);
        }
        setSpiceModalItem(null);
    };

    const updateQty = (cartItemId, delta) => {
        setCart(cart.map(i => {
            if (i.cartItemId === cartItemId) return { ...i, qty: Math.max(0, i.qty + delta) };
            return i;
        }).filter(i => i.qty > 0));
    };

    const removeFromCart = (cartItemId) => setCart(cart.filter(i => i.cartItemId !== cartItemId));
    const clearCart = () => {
        if (window.confirm("Clear the entire order?")) {
             setCart([]); localStorage.removeItem('omnipos_draft_cart');
        }
    }

    const cartTotal = cart.reduce((sum, i) => sum + (i.price * i.qty), 0);

    const toggleTable = (id) => {
        const selected = customerInfo.tableId ? customerInfo.tableId.split(',') : [];
        if (selected.includes(id)) {
            setCustomerInfo({ ...customerInfo, tableId: selected.filter(tid => tid !== id).join(',') });
        } else {
            if (totalSelectedCapacity >= customerInfo.guestCount) return;
            setCustomerInfo({ ...customerInfo, tableId: [...selected, id].join(',') });
        }
    };

    const selectedTableIds = customerInfo.tableId ? (customerInfo.tableId || '').split(',').filter(Boolean) : [];
    const totalSelectedCapacity = selectedTableIds.reduce((sum, tid) => sum + Number(tables.find(t => t.id === tid)?.cap || 0), 0);
    const isOverAllocated = selectedTableIds.length > 1 && selectedTableIds.some(tid => (totalSelectedCapacity - Number(tables.find(t => t.id === tid)?.cap || 0)) >= customerInfo.guestCount);
    const isCapacityInsufficient = customerInfo.tableId && totalSelectedCapacity < customerInfo.guestCount;

    const handleCompleteOrder = async (isPayNow = false) => {
        if (isSubmitting) return;

        if (orderType === 'Dine-in' && (!customerInfo.tableId || isCapacityInsufficient)) {
            setShowCustomerModal(true);
            return useStore.getState().addNotification({ title: 'Table Required', message: `Assign tables for ${customerInfo.guestCount} guests.`, type: 'warning' });
        }

        const currentState = useStore.getState();
        for (const cartItem of cart) {
            const storeItem = currentState.menuItems.find(mi => mi.id === cartItem.id);
            if (storeItem && typeof storeItem.stockQuantity === 'number' && cartItem.qty > storeItem.stockQuantity) {
                return currentState.addNotification({ title: 'Sold Out', message: `${storeItem.name} has only ${storeItem.stockQuantity} left.`, type: 'error' });
            }
        }

        setIsSubmitting(true);
        try {
            const orderData = {
                customerName: customerInfo.name || (orderType === 'Takeaway' ? 'Takeaway' : 'Dine-in'),
                customerEmail: customerInfo.email,
                customerPhone: customerInfo.phone,
                tableId: orderType === 'Takeaway' ? '' : customerInfo.tableId,
                notes: customerInfo.notes,
                guestCount: orderType === 'Takeaway' ? 1 : customerInfo.guestCount,
                operatorName: user?.fullName || user?.name || user?.username || 'System',
                items: cart,
                amount: cartTotal.toFixed(2),
                type: orderType
            };

            const newOrderId = await createOrder(orderData);
            localStorage.removeItem('omnipos_draft_cart');

            if (isPayNow && newOrderId) {
                setCreatedOrderId(newOrderId); setPaymentMode(true);
            } else {
                setView('Dashboard');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    // Payment Calculations
    const serviceChargeAmount = serviceChargeEnabled ? cartTotal * (serviceChargePercent / 100) : 0;
    const maxDiscountPercent = 100;
    let discountAmount = 0;
    if (discountEnabled) {
        if (discountType === 'percentage') {
            const limitedPercent = Math.min(discountValue, maxDiscountPercent);
            discountAmount = cartTotal * (limitedPercent / 100);
        } else {
            discountAmount = Math.min(parseFloat(discountValue) || 0, cartTotal);
        }
    }
    const couponDiscountAmount = couponData ? cartTotal * (couponData.discountPercent / 100) : 0;
    const finalTotal = Math.max(0, cartTotal + serviceChargeAmount - discountAmount - couponDiscountAmount);

    const handleProcessPayment = async (method) => {
        if (!createdOrderId || isProcessingPayment) return;
        setIsProcessingPayment(true);
        try {
            await completePayment(createdOrderId, method, {
                serviceCharge: serviceChargeAmount,
                discount: discountAmount + couponDiscountAmount,
                discountType: discountEnabled ? discountType : (couponData ? 'coupon' : 'none'),
                discountReason: couponData ? `Coupon: ${couponData.code}` : (discountEnabled ? discountReason : ''),
                couponCode: couponData?.code || null,
                couponId: couponData?.id || null,
                finalTotal: finalTotal
            }, true);
            setPaymentMode(false); setCreatedOrderId(null); setView('Dashboard');
            // reset state
            setServiceChargeEnabled(false);
            setDiscountEnabled(false);
            setDiscountValue(0);
            setDiscountReason('');
            setCouponCode('');
            setCouponData(null);
            setCouponError('');
        } finally {
            setIsProcessingPayment(false);
        }
    };

    // -------------------------------------------------------------------------------- //
    // RENDER
    // -------------------------------------------------------------------------------- //

    if (paymentMode) {
        return (
            <AnimatePresence mode="wait">
                <motion.div key="paymentMode" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                    className="glass-card rounded-3xl p-6 md:p-10 max-w-2xl mx-auto border border-primary/20 w-full mt-10"
                >
                    <h2 className="text-2xl font-bold mb-6 text-text text-center">Complete Payment</h2>
                    
                    <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-2xl p-5 space-y-4 mb-8">
                        {/* Subtotal */}
                        <div className="flex justify-between items-center pb-3 border-b border-primary/10">
                            <span className="text-sm font-bold text-muted">Subtotal</span>
                            <span className="text-lg font-black text-text">£{cartTotal.toFixed(2)}</span>
                        </div>

                        {/* Service Charge */}
                        <div className="space-y-3">
                            <div className="flex items-center gap-3">
                                <input
                                    type="checkbox"
                                    id="serviceChargeEntry"
                                    checked={serviceChargeEnabled}
                                    onChange={(e) => setServiceChargeEnabled(e.target.checked)}
                                    className="w-5 h-5 accent-primary cursor-pointer"
                                />
                                <label htmlFor="serviceChargeEntry" className="text-sm font-bold text-text cursor-pointer flex-1">
                                    Service Charge
                                </label>
                                {serviceChargeEnabled && (
                                    <span className="text-sm font-black text-success">+£{serviceChargeAmount.toFixed(2)}</span>
                                )}
                            </div>
                            {serviceChargeEnabled && (
                                <div className="flex items-center gap-2 pl-8">
                                    <input
                                        type="number"
                                        value={serviceChargePercent}
                                        onChange={(e) => setServiceChargePercent(Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)))}
                                        className="w-20 px-3 py-2 bg-slate-900/50 border border-primary/20 rounded-lg text-sm font-bold text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
                                        min="0"
                                        max="100"
                                        step="1"
                                    />
                                    <span className="text-sm font-bold text-muted">%</span>
                                </div>
                            )}
                        </div>

                        {/* Discount */}
                        <div className="space-y-3">
                            <div className="flex items-center gap-3">
                                <input
                                    type="checkbox"
                                    id="discountEntry"
                                    checked={discountEnabled}
                                    onChange={(e) => setDiscountEnabled(e.target.checked)}
                                    className="w-5 h-5 accent-warning cursor-pointer"
                                />
                                <label htmlFor="discountEntry" className="text-sm font-bold text-text cursor-pointer flex-1">
                                    Discount
                                </label>
                                {discountEnabled && (
                                    <span className="text-sm font-black text-warning">-£{discountAmount.toFixed(2)}</span>
                                )}
                            </div>
                            {discountEnabled && (
                                <div className="pl-8 space-y-3">
                                    <div className="flex gap-2">
                                        <button onClick={() => setDiscountType('percentage')} className={`flex-1 py-2 px-3 rounded-lg text-xs font-black uppercase transition-all ${discountType === 'percentage' ? 'bg-warning text-slate-950 shadow-lg' : 'bg-warning/20 text-warning border border-warning/30'}`}>
                                            Percentage
                                        </button>
                                        <button onClick={() => setDiscountType('amount')} className={`flex-1 py-2 px-3 rounded-lg text-xs font-black uppercase transition-all ${discountType === 'amount' ? 'bg-warning text-slate-950 shadow-lg' : 'bg-warning/20 text-warning border border-warning/30'}`}>
                                            Amount
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {discountType === 'amount' && <span className="text-sm font-bold text-muted">£</span>}
                                        <input
                                            type="number"
                                            value={discountValue}
                                            onChange={(e) => setDiscountValue(parseFloat(e.target.value) || 0)}
                                            className="flex-1 px-3 py-2 bg-slate-900/50 border border-warning/20 rounded-lg text-sm font-bold text-text focus:outline-none focus:ring-2 focus:ring-warning/50"
                                            min="0"
                                            max={discountType === 'percentage' ? maxDiscountPercent : cartTotal}
                                            step={discountType === 'percentage' ? '1' : '0.01'}
                                        />
                                        {discountType === 'percentage' && <span className="text-sm font-bold text-muted">%</span>}
                                    </div>
                                    <div className="mt-4">
                                        <label className="text-[10px] font-black uppercase text-muted mb-2 block">Reason for Discount</label>
                                        <textarea
                                            className="w-full bg-slate-900/50 border border-warning/20 rounded-xl py-2 px-3 text-xs font-bold text-text focus:outline-none focus:ring-2 focus:ring-warning/50"
                                            placeholder="Enter reason for applying discount..."
                                            value={discountReason}
                                            onChange={(e) => setDiscountReason(e.target.value)}
                                            rows={2}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Coupon Code */}
                        <div className="space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-5 h-5 flex items-center justify-center text-purple-400 flex-shrink-0">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                                </div>
                                <span className="text-sm font-bold text-text flex-1">Coupon Code</span>
                                {couponData && (
                                    <span className="text-sm font-black text-purple-400">-£{couponDiscountAmount.toFixed(2)}</span>
                                )}
                            </div>

                            {!couponData ? (
                                <div className="pl-8 flex gap-2">
                                    <input
                                        type="text"
                                        placeholder="Enter coupon code..."
                                        value={couponCode}
                                        onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(''); }}
                                        onKeyDown={(e) => e.key === 'Enter' && couponCode.trim() && !couponLoading && (async () => {
                                            setCouponLoading(true); setCouponError('');
                                            try {
                                                const res = await validateCoupon(couponCode.trim());
                                                if (res?.couponId) { setCouponData({ code: res.code || couponCode.trim(), discountPercent: res.discountPercent, id: res.couponId }); setCouponCode(''); }
                                                else setCouponError('Invalid coupon code');
                                            } catch (e) { setCouponError(e.message); }
                                            finally { setCouponLoading(false); }
                                        })()}
                                        className="flex-1 px-3 py-2 bg-slate-900/50 border border-purple-400/30 rounded-lg text-sm font-bold text-text focus:outline-none focus:ring-2 focus:ring-purple-400/50 font-mono uppercase tracking-widest"
                                    />
                                    <button
                                        disabled={couponLoading || !couponCode.trim()}
                                        onClick={async () => {
                                            setCouponLoading(true); setCouponError('');
                                            try {
                                                const res = await validateCoupon(couponCode.trim());
                                                if (res?.couponId) { setCouponData({ code: res.code || couponCode.trim(), discountPercent: res.discountPercent, id: res.couponId }); setCouponCode(''); }
                                                else setCouponError('Invalid coupon code');
                                            } catch (e) { setCouponError(e.message); }
                                            finally { setCouponLoading(false); }
                                        }}
                                        className="px-4 py-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-400 border border-purple-400/30 rounded-lg text-xs font-black uppercase transition-all disabled:opacity-50 flex items-center gap-1"
                                    >
                                        {couponLoading ? <svg className="animate-spin w-3 h-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg> : 'Apply'}
                                    </button>
                                </div>
                            ) : (
                                <div className="pl-8 flex items-center gap-3">
                                    <div className="flex-1 bg-purple-500/10 border border-purple-400/30 rounded-lg px-3 py-2 flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-purple-400"><polyline points="20 6 9 17 4 12"/></svg>
                                        <span className="text-sm font-black text-purple-400 font-mono tracking-widest">{couponData.code}</span>
                                        <span className="text-xs font-black text-purple-300/70">({couponData.discountPercent}% off)</span>
                                    </div>
                                    <button
                                        onClick={() => { setCouponData(null); setCouponCode(''); setCouponError(''); }}
                                        className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-400/20 transition-all"
                                        title="Remove coupon"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                    </button>
                                </div>
                            )}
                            {couponError && (
                                <p className="pl-8 text-xs font-bold text-red-400">{couponError}</p>
                            )}
                        </div>

                        {/* Final Total */}
                        <div className="flex justify-between items-center pt-3 border-t-2 border-primary/30">
                            <span className="text-base font-black text-primary uppercase">Final Total</span>
                            <span className="text-3xl font-black text-primary">£{finalTotal.toFixed(2)}</span>
                        </div>
                    </div>

                    {!paymentSubMethod ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <button onClick={() => setPaymentSubMethod('Cash')} className="bg-success/20 hover:bg-success/30 text-success border border-success/30 font-black py-8 rounded-2xl flex flex-col items-center justify-center gap-3 transition-all"><Banknote size={32} /><span className="text-xl">Cash</span></button>
                            <button onClick={() => handleProcessPayment('Card')} disabled={isProcessingPayment} className="bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 font-black py-8 rounded-2xl flex flex-col items-center justify-center gap-3 transition-all"><CreditCard size={32} /><span className="text-xl">{isProcessingPayment ? 'Processing...' : 'Card Terminal'}</span></button>
                        </div>
                    ) : paymentSubMethod === 'Cash' ? (
                        <div className="bg-glass/20 p-6 rounded-3xl border border-text/10">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-xl font-bold text-text">Cash Payment</h3><button onClick={() => { setPaymentSubMethod(null); setCashReceived(''); }} className="text-muted hover:text-text transition-colors"><ArrowLeft size={24} /></button>
                            </div>
                            <div className="mb-6"><label className="text-sm font-bold text-muted mb-2 block">Amount Received (£)</label>
                                <div className="relative"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-text/50 font-bold text-xl">£</span>
                                    <input type="number" min={finalTotal} step="0.01" className="w-full bg-slate-900/50 border border-text/10 rounded-2xl py-4 pl-10 pr-4 text-2xl font-black text-text focus:outline-none focus:border-success/50 transition-colors" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder="0.00" autoFocus />
                                </div>
                            </div>
                            <div className="grid grid-cols-4 gap-2 mb-8">
                                {[5, 10, 20, 50].map(amt => <button key={amt} onClick={() => setCashReceived(amt.toString())} className="bg-glass/20 hover:bg-glass/40 text-text font-bold py-3 rounded-xl border border-text/10 transition-colors">£{amt}</button>)}
                            </div>
                            {Number(cashReceived) >= finalTotal ? (
                                <div className="mb-8 p-4 bg-success/10 border border-success/20 rounded-2xl flex justify-between items-center"><span className="text-success font-bold">Change Due</span><span className="text-2xl font-black text-success">£{(Number(cashReceived) - finalTotal).toFixed(2)}</span></div>
                            ) : cashReceived !== '' ? (
                                <div className="mb-8 p-4 bg-accent/10 border border-accent/20 rounded-2xl text-accent font-bold text-center">Insufficient funds</div>
                            ) : null}
                            <button onClick={() => handleProcessPayment('Cash')} disabled={!cashReceived || Number(cashReceived) < finalTotal || isProcessingPayment} className="w-full bg-success text-slate-950 font-black py-4 rounded-2xl hover:scale-[1.02] transition-transform shadow-xl shadow-success/20 disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2">
                                <CheckCircle size={24} />{isProcessingPayment ? 'Processing...' : 'Complete Payment'}
                            </button>
                        </div>
                    ) : null}
                </motion.div>
            </AnimatePresence>
        );
    }

    return (
        <div className="flex flex-col h-[calc(100vh-1rem)] w-full relative pt-2 overflow-hidden gap-4">
            {/* Navigation Bar */}
            <div className="flex justify-between items-center bg-glass/20 p-2 md:p-4 rounded-2xl border border-text/5 shrink-0">
                <button onClick={() => setView('Dashboard')} className="flex items-center gap-2 bg-text/5 hover:bg-text/10 text-text px-4 py-2 rounded-xl font-bold transition-all"><ArrowLeft size={20} /><span className="hidden sm:inline">Back</span></button>
                <div className="flex bg-glass/20 p-1 rounded-xl relative">
                    <button onClick={() => setOrderType('Dine-in')} className={`px-4 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition-all relative z-10 ${orderType === 'Dine-in' ? 'text-slate-900 shadow-sm' : 'text-muted hover:text-text'}`}>Dine-In</button>
                    <button onClick={() => setOrderType('Takeaway')} className={`px-4 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition-all relative z-10 ${orderType === 'Takeaway' ? 'text-slate-900 shadow-sm' : 'text-muted hover:text-text'}`}>Takeaway</button>
                    <div className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-primary rounded-lg transition-transform duration-300 ease-in-out`} style={{ transform: `translateX(${orderType === 'Dine-in' ? '4px' : 'calc(100% + 4px)'})` }} />
                </div>
            </div>

            {/* Main 3-Column POS Layout */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-[380px_120px_1fr] xl:grid-cols-[400px_180px_1fr] gap-4 min-h-0 relative">
                {/* COLUMN 1: Cart & Ticket */}
                <div className="glass-card flex flex-col rounded-3xl overflow-hidden border border-text/5 relative">
                    {/* Customer Header */}
                    <button onClick={() => setShowCustomerModal(true)} className="bg-primary/20 hover:bg-primary/30 text-primary p-4 text-left border-b border-primary/20 transition-colors shrink-0 flex items-center justify-between">
                        <div>
                            <div className="font-bold text-lg mb-0.5 flex items-center gap-2"><User size={18} />{customerInfo.name || (orderType === 'Takeaway' ? 'Walk-in Takeaway' : 'Walk-in Customer')}</div>
                            <div className="text-xs font-medium text-primary/80 flex items-center gap-2"><MapPin size={14} />{orderType === 'Takeaway' ? 'Pickup at Counter' : (selectedTableIds.length > 0 ? `Tables: ${selectedTableIds.map(tid => tables.find(t=>t.id===tid)?.num).join(', ')} (${customerInfo.guestCount} Guests)` : `Select Table (${customerInfo.guestCount} Guests)`)}</div>
                        </div>
                        <Edit3 size={18} />
                    </button>

                    {/* Cart Items */}
                    <div className="flex-1 overflow-y-auto p-4 scrollbar-hide bg-slate-900/40">
                        {cart.length === 0 ? (
                            <div className="text-muted text-sm italic text-center py-20 flex flex-col items-center gap-4"><ShoppingCart size={48} className="opacity-20" />Cart is empty. Select items to begin.</div>
                        ) : (
                            cart.map(item => (
                                <div key={item.cartItemId} className="flex gap-3 border-b border-text/10 pb-4 mb-4 last:border-0 last:mb-0 last:pb-0">
                                    <div className="flex-1">
                                        <div className="flex items-start justify-between"><div className="font-bold text-base text-text leading-tight">{item.name}</div><div className="font-black text-text ml-2">£{(item.price * item.qty).toFixed(2)}</div></div>
                                        {item.spice && (<div className="mt-1"><span className="text-[9px] font-black px-1.5 py-0.5 rounded border uppercase text-warning border-warning/50">{item.spice}</span></div>)}
                                        <div className="flex items-center gap-4 mt-3">
                                            <div className="flex items-center gap-2 bg-glass/20 rounded-lg p-1 border border-text/10">
                                                <button onClick={() => updateQty(item.cartItemId, -1)} className="p-1.5 hover:bg-text/10 rounded-md transition-colors"><Minus size={16} /></button><span className="font-black text-sm text-text min-w-[20px] text-center">{item.qty}</span>
                                                <button onClick={() => updateQty(item.cartItemId, 1)} className="p-1.5 hover:bg-text/10 rounded-md transition-colors disabled:opacity-30"><Plus size={16} /></button>
                                            </div>
                                            <button onClick={() => removeFromCart(item.cartItemId)} className="p-2 text-muted hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors ml-auto"><Trash2 size={16} /></button>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Totals & Actions */}
                    <div className="p-4 bg-glass/40 border-t border-text/10 shrink-0 shadow-[0_-10px_30px_rgba(0,0,0,0.2)]">
                        <div className="flex justify-between items-center mb-1"><span className="text-muted text-sm font-bold">Subtotal</span><span className="text-text font-black text-lg">£{cartTotal.toFixed(2)}</span></div>
                        <div className="flex justify-between items-center mb-6 pt-3 border-t border-text/10"><span className="text-text text-xl font-black">Total</span><span className="text-primary text-3xl font-black">£{cartTotal.toFixed(2)}</span></div>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                            <button disabled={cart.length === 0 || isSubmitting} onClick={() => handleCompleteOrder(false)} className="bg-glass/20 border border-primary/30 text-text font-black py-4 rounded-xl flex flex-col items-center justify-center disabled:opacity-30 hover:bg-primary/10 transition-colors"><span className="text-[10px] text-primary uppercase tracking-widest mb-1">Kitchen</span><span>{isSubmitting ? 'Sending...' : 'Send Order'}</span></button>
                            <button disabled={cart.length === 0 || isSubmitting} onClick={() => handleCompleteOrder(true)} className="bg-success text-slate-950 font-black py-4 rounded-xl flex flex-col items-center justify-center disabled:opacity-30 hover:scale-[1.02] shadow-lg shadow-success/20"><span className="text-[10px] uppercase tracking-widest mb-1 opacity-80">Checkout</span><span>Pay Now</span></button>
                        </div>
                        <button disabled={cart.length === 0} onClick={clearCart} className="w-full py-3 text-red-400 text-xs font-bold uppercase tracking-widest hover:bg-red-400/10 rounded-xl transition-colors disabled:opacity-30">Void Order</button>
                    </div>
                </div>

                {/* COLUMN 2: Categories */}
                <div className="hidden lg:flex flex-col gap-2 overflow-y-auto pr-2 scrollbar-hide py-1">
                    {['All', ...categories].map(cat => (
                        <button key={cat} onClick={() => setActiveCategory(cat)} className={`p-4 rounded-2xl text-sm font-black transition-all border text-left flex items-center justify-between ${activeCategory === cat ? 'bg-primary text-slate-950 border-primary shadow-lg scale-[1.02]' : 'bg-glass/20 text-muted border-text/5 hover:border-text/20 hover:bg-glass/30'}`}>
                            <span>{cat === 'All' ? 'All Items' : cat}</span>{activeCategory === cat && <ArrowRight size={16} />}
                        </button>
                    ))}
                </div>

                {/* COLUMN 3: Menu Items */}
                <div className="glass-card rounded-3xl p-4 overflow-y-auto border border-text/5 bg-slate-900/40 min-h-0 relative">
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {(activeCategory === 'All' ? menuItems : menuItems.filter(i => (typeof i.cat === 'string' ? i.cat.split(',') : (i.cat || [])).map(c=>c.trim()).includes(activeCategory))).map(item => {
                            const isItemDisabled = item.stock === 'Not Available' || (typeof item.stockQuantity === 'number' && item.stockQuantity === 0);
                            return (
                                <button key={item.id} disabled={isItemDisabled} onClick={() => addToCart(item)} className={`bg-glass/20 border border-text/5 rounded-2xl flex flex-col text-left group transition-all hover:-translate-y-1 hover:border-primary/30 h-full overflow-hidden ${isItemDisabled ? 'opacity-40 grayscale cursor-not-allowed' : ''}`}>
                                    <div className="h-28 w-full bg-slate-800 relative overflow-hidden shrink-0">
                                        <img src={item.image} className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                                        <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end"><span className="text-lg font-black text-white drop-shadow-md">£{item.price.toFixed(2)}</span><div className="bg-primary/90 text-slate-950 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"><Plus size={16} /></div></div>
                                        {['Not Available', 'Low'].includes(item.stock) && (<div className="absolute top-2 left-2"><span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded shadow-lg ${item.stock === 'Not Available' ? 'bg-slate-900 text-slate-400' : 'bg-red-500 text-white animate-pulse'}`}>{item.stock === 'Not Available' ? 'Sold Out' : 'Low Stock'}</span></div>)}
                                    </div>
                                    <div className="p-3 flex-1 flex flex-col">
                                        <div className="font-bold text-sm text-text leading-tight mb-1 line-clamp-2">{item.name}</div>
                                        <div className="mt-auto pt-2 flex justify-between tracking-tight text-[10px]">
                                            {item.allergens ? <span className="text-red-400 truncate"><span className="text-[8px] mr-1">⚠</span>{item.allergens}</span> : <span/>}
                                            {typeof item.stockQuantity === 'number' && <span className={`font-bold ml-1 shrink-0 ${item.stockQuantity > 0 ? 'text-primary' : 'text-red-500'}`}>{item.stockQuantity} left</span>}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Modal: Customer & Table Info */}
            <AnimatePresence>
                {showCustomerModal && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
                        <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} className="bg-[#0f172a] border border-text/10 rounded-3xl p-6 md:p-8 max-w-2xl w-full shadow-2xl overflow-y-auto max-h-[90vh]">
                            <div className="flex justify-between items-center mb-6"><h3 className="text-2xl font-bold text-text flex items-center gap-2"><User className="text-primary" /> Order Details</h3><button onClick={() => setShowCustomerModal(false)} className="p-2 hover:bg-glass/20 rounded-xl transition-colors"><XCircle size={24} className="text-muted" /></button></div>
                            <div className="grid gap-6">
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div className="flex flex-col gap-2"><label className="text-xs font-bold text-muted uppercase">Full Name</label><input className="bg-glass/20 border border-text/10 rounded-xl p-3 text-text focus:outline-none focus:ring-2 focus:ring-primary/50 text-base" value={customerInfo.name} onChange={e => setCustomerInfo({ ...customerInfo, name: e.target.value })} placeholder="Customer Name" /></div>
                                    <div className="flex flex-col gap-2"><label className="text-xs font-bold text-muted uppercase">Phone</label><input className="bg-glass/20 border border-text/10 rounded-xl p-3 text-text focus:outline-none focus:ring-2 focus:ring-primary/50 text-base" value={customerInfo.phone} onChange={e => setCustomerInfo({ ...customerInfo, phone: e.target.value })} placeholder="+44 7... " /></div>
                                </div>
                                <div className="flex flex-col gap-2"><label className="text-xs font-bold text-muted uppercase">Notes</label><textarea className="w-full bg-glass/20 border border-text/10 rounded-xl p-3 text-text focus:outline-none focus:ring-2 h-20 resize-none" value={customerInfo.notes} onChange={e => setCustomerInfo({ ...customerInfo, notes: e.target.value })} placeholder="Allergies, special requests" /></div>

                                {orderType === 'Dine-in' && (
                                    <>
                                        <div className="flex flex-col gap-2 border-t border-text/10 pt-4"><label className="text-xs font-bold text-text uppercase flex items-center gap-2"><Users size={16} className="text-primary" /> Number of Guests</label>
                                            <div className="flex items-center gap-4 bg-glass/20 border border-text/10 rounded-xl p-2 max-w-[200px]"><button onClick={() => setCustomerInfo({ ...customerInfo, guestCount: Math.max(1, customerInfo.guestCount - 1) })} className="p-3 hover:bg-glass/20 rounded-lg text-text"><Minus size={20} /></button><div className="flex-1 text-center text-xl font-black text-primary">{customerInfo.guestCount}</div><button onClick={() => setCustomerInfo({ ...customerInfo, guestCount: customerInfo.guestCount + 1 })} className="p-3 hover:bg-glass/20 rounded-lg text-text"><Plus size={20} /></button></div>
                                        </div>
                                        <div className="flex flex-col gap-2"><label className="text-xs font-bold text-text uppercase flex items-center gap-2"><MapPin size={16} className="text-primary" /> Assign Table(s)</label>
                                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-2">
                                                {tables.map(t => {
                                                    const isSelected = (customerInfo.tableId || '').split(',').includes(t.id);
                                                    const isOccupied = t.status === 'Occupied' || t.status === 'Reserved';
                                                    const isDisabled = isOccupied || (!isSelected && totalSelectedCapacity >= customerInfo.guestCount);
                                                    return (
                                                        <button key={t.id} disabled={isDisabled} onClick={() => toggleTable(t.id)} className={`p-3 rounded-xl border text-center transition-all ${isSelected ? 'bg-primary border-primary text-slate-950 shadow-lg' : isOccupied ? 'bg-red-500/10 border-red-500/20 text-red-400 opacity-40' : isDisabled ? 'bg-glass/10 border-text/5 text-muted opacity-30' : 'bg-glass/20 border-text/10 text-text hover:bg-glass/30'}`}>
                                                            <div className="font-black text-lg">{t.num}</div>{isOccupied && <div className="text-[8px] font-black uppercase tracking-widest mt-0.5">{t.status}</div>}{!isOccupied && t.cap && <div className={`text-[9px] font-bold mt-0.5 ${isSelected ? 'text-slate-800' : 'text-muted'}`}>{t.cap} px</div>}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        {isCapacityInsufficient && <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold">Insufficient capacity for {customerInfo.guestCount} guests.</div>}
                                    </>
                                )}
                                <button onClick={() => setShowCustomerModal(false)} className="mt-4 bg-primary text-slate-950 font-black py-4 rounded-xl shadow-lg hover:scale-[1.02] transition-transform">Done</button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
            
            <AnimatePresence>
                {spiceModalItem && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-slate-950/80 backdrop-blur-md">
                        <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} className="bg-[#0f172a] rounded-[2.5rem] p-8 max-w-sm w-full border border-primary/20 shadow-2xl">
                            <h3 className="text-2xl font-bold text-text mb-2">Spice Level</h3><p className="text-muted text-sm mb-6">For <span className="text-primary font-bold">{spiceModalItem.name}</span></p>
                            <div className="grid gap-3">
                                {[{ label: 'Mild', color: 'text-success bg-success/10 border-success/20' }, { label: 'Medium', color: 'text-warning bg-warning/10 border-warning/20' }, { label: 'Spicy', color: 'text-orange-500 bg-orange-500/10 border-orange-500/20' }, { label: 'Extra Spicy', color: 'text-red-500 bg-red-500/10 border-red-500/20' }].map(s => (
                                    <button key={s.label} onClick={() => addToCart(spiceModalItem, s.label)} className={`w-full p-4 rounded-2xl border font-bold text-lg hover:scale-[1.02] ${s.color}`}>{s.label}</button>
                                ))}
                                <button onClick={() => setSpiceModalItem(null)} className="mt-2 text-muted font-bold p-4 hover:text-text">Cancel</button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default OrderEntry;
