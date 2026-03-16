import React, { useState, useEffect } from 'react';
import { Users, TrendingUp, Calendar, Phone, Mail, AlertCircle } from 'lucide-react';
import { useStore } from '../store/useStore';

/**
 * Customers Page
 * Displays customer directory with basic loyalty tracking
 */
const Customers = () => {
    const { customers, updateCustomer, deleteCustomer } = useStore();
    
    console.log('[Customers.jsx] Rendering with global customers count:', customers.length);

    return (
        <div className="p-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <Users className="w-8 h-8 text-sky-400" />
                    <div>
                        <h1 className="text-2xl font-bold text-slate-100">Customers</h1>
                        <p className="text-slate-400">
                            {customers.length} customer{customers.length !== 1 ? 's' : ''} total
                        </p>
                    </div>
                </div>
            </div>

            {/* Customer List */}
            {customers.length === 0 ? (
                <div className="text-center py-12 bg-slate-800/50 rounded-lg border border-slate-700">
                    <Users className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-slate-300 mb-2">No Customers Yet</h3>
                    <p className="text-slate-400">Customer records will appear here after orders are placed</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {customers.map((customer) => (
                        <div
                            key={customer.id} // Changed from customerId to id as per store model
                            className="bg-slate-800/70 backdrop-blur-sm border border-slate-700 rounded-lg p-5 hover:border-sky-500/50 transition"
                        >
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex-1">
                                    <h3 className="text-lg font-bold text-slate-100 mb-1">{customer.name}</h3>
                                </div>
                            </div>

                            <div className="space-y-2 mb-4">
                                {customer.email && (
                                    <div className="flex items-center gap-2 text-sm text-slate-300">
                                        <Mail className="w-4 h-4 text-slate-500" />
                                        <span className="truncate">{customer.email}</span>
                                    </div>
                                )}
                                {customer.phone && (
                                    <div className="flex items-center gap-2 text-sm text-slate-300">
                                        <Phone className="w-4 h-4 text-slate-500" />
                                        <span>{customer.phone}</span>
                                    </div>
                                )}
                            </div>

                            {/* Loyalty Stats */}
                            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-700">
                                <div>
                                    <div className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                                        <TrendingUp className="w-3 h-3" />
                                        Total Spend
                                    </div>
                                    <div className="text-lg font-bold text-sky-400">
                                        £{customer.totalSpend?.toFixed(2) || '0.00'}
                                    </div>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                                        <Calendar className="w-3 h-3" />
                                        Total Orders
                                    </div>
                                    <div className="text-lg font-bold text-sky-400">
                                        {customer.totalOrders || 0}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default Customers;
