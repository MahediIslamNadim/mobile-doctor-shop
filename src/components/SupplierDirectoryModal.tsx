"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Download,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT } from "@/lib/format";
import {
  buildSupplierOrderWhatsAppUrl,
  buildSuppliersCsv,
  DEFAULT_WHOLESALE_SUPPLIERS,
  loadWholesaleSuppliers,
  matchLowStockToSuppliers,
  saveWholesaleSuppliers,
  SUPPLIER_PAYMENT_LABELS,
  SUPPLIER_PAYMENT_TERMS,
  SupplierPaymentTerms,
  WholesaleSupplier,
} from "@/lib/suppliers";
import {
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PartCategory,
} from "@/lib/types";

interface SupplierDirectoryModalProps {
  open: boolean;
  onClose: () => void;
}

export function SupplierDirectoryModal({
  open,
  onClose,
}: SupplierDirectoryModalProps) {
  const { inventoryParts, settings, showToast } = useLedger();

  const [suppliers, setSuppliers] = useState<WholesaleSupplier[]>(
    DEFAULT_WHOLESALE_SUPPLIERS
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState<PartCategory | "ALL">(
    "ALL"
  );

  // Add form state
  const [name, setName] = useState("");
  const [marketLocation, setMarketLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [primarySpecialty, setPrimarySpecialty] =
    useState<PartCategory>("display");
  const [paymentTerms, setPaymentTerms] =
    useState<SupplierPaymentTerms>("Courier COD");
  const [courierSupport, setCourierSupport] = useState(true);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setSuppliers(loadWholesaleSuppliers());
  }, [open]);

  const allMatches = useMemo(
    () => matchLowStockToSuppliers(suppliers, inventoryParts),
    [suppliers, inventoryParts]
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMatches.filter((m) => {
      if (
        specialtyFilter !== "ALL" &&
        !m.supplier.specialties.includes(specialtyFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.supplier.name.toLowerCase().includes(q) ||
        m.supplier.marketLocation.toLowerCase().includes(q) ||
        m.supplier.phone.includes(q) ||
        (m.supplier.notes || "").toLowerCase().includes(q)
      );
    });
  }, [allMatches, searchQuery, specialtyFilter]);

  const lowStockCount = useMemo(
    () =>
      inventoryParts.filter(
        (p) => (Number(p.qty_in_stock) || 0) <= (Number(p.low_stock_threshold) || 0)
      ).length,
    [inventoryParts]
  );

  const courierOrCreditCount = useMemo(
    () =>
      suppliers.filter(
        (s) => s.courierSupport || s.paymentTerms !== "Cash"
      ).length,
    [suppliers]
  );

  if (!open) return null;

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanPhone) {
      showToast("সাপ্লায়ারের নাম এবং ফোন নম্বর লিখুন।", "error");
      return;
    }

    const nextSupplier: WholesaleSupplier = {
      id: `sup-${Date.now()}`,
      name: cleanName,
      marketLocation: marketLocation.trim() || "ঢাকা / লোকাল মার্কেট",
      phone: cleanPhone,
      specialties: [primarySpecialty],
      paymentTerms,
      courierSupport,
      notes: notes.trim() || undefined,
    };

    const updated = saveWholesaleSuppliers([nextSupplier, ...suppliers]);
    setSuppliers(updated);
    setName("");
    setMarketLocation("");
    setPhone("");
    setNotes("");
    showToast(`"${cleanName}" সাপ্লায়ার তালিকায় যোগ হয়েছে।`, "success");
  };

  const handleDeleteSupplier = (id: string) => {
    const updated = saveWholesaleSuppliers(suppliers.filter((s) => s.id !== id));
    setSuppliers(updated);
    showToast("সাপ্লায়ার তালিকা থেকে সরানো হয়েছে।", "info");
  };

  const handleRestoreDefaults = () => {
    const updated = saveWholesaleSuppliers(DEFAULT_WHOLESALE_SUPPLIERS);
    setSuppliers(updated);
    showToast("ডিফল্ট হোলসেল সাপ্লায়ার তালিকা রিস্টোর হয়েছে।", "info");
  };

  const handleExportCsv = () => {
    const csv = buildSuppliersCsv(filteredMatches);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wholesale-parts-suppliers.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("সাপ্লায়ার তালিকা CSV ডাউনলোড হয়েছে।", "success");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="হোলসেল পার্টস সাপ্লায়ার ডিরেক্টরি ও অর্ডার হাব"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                হোলসেল পার্টস সাপ্লায়ার ডিরেক্টরি ও ১-ক্লিক WhatsApp অর্ডার
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                মতালেব প্লাজা, পাতুয়াটুলী ও লোকাল পার্টস মহাজনদের তালিকা এবং ক্যাটাগরি-ভিত্তিক লো-স্টক রিস্টক অর্ডার
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] text-[#374151] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Column KPI Strip */}
        <div className="grid grid-cols-3 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb] num">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট হোলসেল সাপ্লায়ার</div>
            <div className="text-base font-bold text-[#111827] mt-0.5">
              {suppliers.length}জন
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">কুরিয়ার / বাকি সুবিধা</div>
            <div className="text-base font-bold text-[#0f766e] mt-0.5">
              {courierOrCreditCount}জন
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">বর্তমান লো-স্টক পার্টস</div>
            <div
              className={`text-base font-bold mt-0.5 ${
                lowStockCount > 0 ? "text-[#b45309]" : "text-[#15803d]"
              }`}
            >
              {lowStockCount}টি আইটেম
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto ledger-scroll p-4 space-y-4">
          {/* Add Supplier Form */}
          <form
            onSubmit={handleAddSupplier}
            className="border border-[#d1d5db] rounded-[4px] bg-[#f9fafb] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs"
          >
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                সাপ্লায়ার / দোকানের নাম
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: আল-মদিনা টেলিকম"
                className="ledger-input w-full py-1.5 px-2.5 text-xs"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                মার্কেট / লোকেশন
              </label>
              <input
                type="text"
                value={marketLocation}
                onChange={(e) => setMarketLocation(e.target.value)}
                placeholder="মতালেব প্লাজা, ঢাকা"
                className="ledger-input w-full py-1.5 px-2 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                ফোন / WhatsApp
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="ledger-input w-full py-1.5 px-2 text-xs num"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                প্রধান পার্টস খাত
              </label>
              <select
                value={primarySpecialty}
                onChange={(e) =>
                  setPrimarySpecialty(e.target.value as PartCategory)
                }
                className="ledger-input w-full py-1.5 px-2 text-xs"
              >
                {PART_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PART_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                পেমেন্ট শর্ত
              </label>
              <select
                value={paymentTerms}
                onChange={(e) =>
                  setPaymentTerms(e.target.value as SupplierPaymentTerms)
                }
                className="ledger-input w-full py-1.5 px-2 text-xs"
              >
                {SUPPLIER_PAYMENT_TERMS.map((term) => (
                  <option key={term} value={term}>
                    {SUPPLIER_PAYMENT_LABELS[term]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1">
              <button
                type="submit"
                className="ledger-btn-primary w-full justify-center py-1.5 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                যোগ
              </button>
            </div>

            <div className="sm:col-span-9">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ঐচ্ছিক নোট: যেমন — OG LCD ভালো রেট দেয়, সুন্দরবন কুরিয়ারে পাঠায়..."
                className="ledger-input w-full py-1 px-2.5 text-[11px]"
              />
            </div>

            <div className="sm:col-span-3 flex items-center gap-1.5 text-[11px] text-[#374151]">
              <input
                id="supplier-courier-check"
                type="checkbox"
                checked={courierSupport}
                onChange={(e) => setCourierSupport(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <label htmlFor="supplier-courier-check" className="cursor-pointer">
                কুরিয়ার ডেলিভারি সাপোর্ট আছে
              </label>
            </div>
          </form>

          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="সাপ্লায়ার নাম, মার্কেট বা ফোন নম্বর খুঁজুন..."
                className="ledger-input w-full pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSpecialtyFilter("ALL")}
                className={`px-2 py-1 rounded-[4px] border text-[11px] font-semibold cursor-pointer ${
                  specialtyFilter === "ALL"
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "bg-white text-[#4b5563] border-[#d1d5db] hover:bg-[#f9fafb]"
                }`}
              >
                সব ({suppliers.length})
              </button>
              {PART_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSpecialtyFilter(cat)}
                  className={`px-2 py-1 rounded-[4px] border text-[11px] font-semibold cursor-pointer ${
                    specialtyFilter === cat
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-white text-[#4b5563] border-[#d1d5db] hover:bg-[#f9fafb]"
                  }`}
                >
                  {PART_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Suppliers Table */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">সাপ্লায়ার ও মার্কেট</th>
                    <th className="py-2 px-2">পার্টস খাত</th>
                    <th className="py-2 px-2">পেমেন্ট / কুরিয়ার</th>
                    <th className="py-2 px-2 text-right">ম্যাচড লো-স্টক</th>
                    <th className="py-2 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {filteredMatches.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 px-4 text-center text-[#6b7280]"
                      >
                        কোনো সাপ্লায়ার পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredMatches.map((match) => {
                      const waUrl = buildSupplierOrderWhatsAppUrl(
                        match,
                        settings.shop_name || "Mobile Doctor",
                        settings.shop_location
                      );
                      return (
                        <tr key={match.supplier.id} className="hover:bg-[#f9fafb]">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#111827]">
                              {match.supplier.name}
                            </div>
                            <div className="text-[11px] text-[#4b5563] num">
                              {match.supplier.marketLocation} · {match.supplier.phone}
                            </div>
                            {match.supplier.notes && (
                              <div className="text-[10px] text-[#6b7280] mt-0.5">
                                {match.supplier.notes}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-2">
                            <div className="flex flex-wrap gap-1">
                              {match.supplier.specialties.map((cat) => (
                                <span
                                  key={cat}
                                  className="px-1.5 py-0.5 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] text-[10px] font-semibold text-[#374151]"
                                >
                                  {PART_CATEGORY_LABELS[cat]}
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="py-2.5 px-2">
                            <div className="text-[11px] font-semibold text-[#111827]">
                              {SUPPLIER_PAYMENT_LABELS[match.supplier.paymentTerms]}
                            </div>
                            {match.supplier.courierSupport && (
                              <div className="inline-flex items-center gap-1 text-[10px] text-[#0f766e] font-medium mt-0.5">
                                <Truck className="w-3 h-3" />
                                কুরিয়ার সাপোর্ট
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-2 text-right num">
                            {match.matchedCount > 0 ? (
                              <div>
                                <div className="font-bold text-[#b45309]">
                                  {match.matchedCount}টি আইটেম
                                </div>
                                <div className="text-[10px] text-[#4b5563]">
                                  আনুমানিক {formatBDT(match.estimatedOrderTotal)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#6b7280]">
                                লো-স্টক নেই
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={`tel:${match.supplier.phone}`}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6]"
                                title="সরাসরি কল করুন"
                              >
                                <Phone className="w-3 h-3" />
                                কল
                              </a>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                                  title="WhatsApp-এ রিস্টক অর্ডার পাঠান"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  {match.matchedCount > 0
                                    ? `অর্ডার (${match.matchedCount})`
                                    : "WhatsApp"}
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteSupplier(match.supplier.id)
                                }
                                className="p-1 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#fef2f2] hover:border-[#fecaca] text-[#6b7280] hover:text-[#b91c1c] cursor-pointer"
                                title="সাপ্লায়ার মুছুন"
                                aria-label={`${match.supplier.name} মুছুন`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ডিফল্ট সাপ্লায়ার
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5 text-[#0f766e]" />
            CSV ডাউনলোড
          </button>
        </div>
      </div>
    </div>
  );
}
