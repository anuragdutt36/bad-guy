import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Zap,
  Check
} from 'lucide-react';
import { fetchPublicBillApi, markPaidPublicApi } from '../api.js';

export default function PublicPaymentPage({ billId, debtorId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [utrInput, setUtrInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function loadBill() {
      try {
        const res = await fetchPublicBillApi(billId, debtorId);
        if (res && res.success) {
          setData(res);
        } else {
          setError('Receipt not found.');
        }
      } catch (err) {
        setError(err.message || 'Failed to load receipt.');
      } finally {
        setLoading(false);
      }
    }
    loadBill();
  }, [billId, debtorId]);

  const handleMarkPaid = async () => {
    setIsSubmitting(true);
    try {
      const res = await markPaidPublicApi(billId, debtorId, utrInput);
      if (res && res.success) {
        setData((prev) => ({
          ...prev,
          debtor: {
            ...prev.debtor,
            status: 'claimed_paid',
            utrNote: utrInput || 'Marked Paid via Web Receipt'
          }
        }));
      }
    } catch (err) {
      alert('Error updating payment status: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F1EA] flex items-center justify-center p-4">
        <div className="bg-white border-2 border-[#2D2D2D] p-4 shadow-[4px_4px_0px_#111111] font-mono-tech text-xs font-extrabold flex items-center gap-2">
          <span className="w-2 h-2 bg-[#111111] animate-ping" />
          LOADING DIGITAL THERMAL RECEIPT...
        </div>
      </div>
    );
  }

  if (error || !data?.bill || !data?.debtor) {
    return (
      <div className="min-h-screen bg-[#F4F1EA] flex items-center justify-center p-4 font-mono-tech">
        <div className="bg-white border-2 border-[#2D2D2D] p-6 shadow-[4px_4px_0px_#111111] max-w-sm w-full text-center space-y-3">
          <div className="w-10 h-10 bg-[#FF4D00] text-white border-2 border-[#2D2D2D] mx-auto flex items-center justify-center font-extrabold text-lg">
            ✕
          </div>
          <h2 className="font-display text-xl font-extrabold uppercase">RECEIPT NOT FOUND</h2>
          <p className="text-xs text-[#111111]/70">{error || 'Receipt cleared or invalid.'}</p>
          <a href="/" className="inline-block brutal-btn bg-[#111111] text-[#D4FF00] border-2 border-[#2D2D2D] px-3.5 py-1.5 text-xs font-extrabold uppercase">
            HOME
          </a>
        </div>
      </div>
    );
  }

  const { bill, debtor } = data;
  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(bill.upiId)}&pn=${encodeURIComponent(bill.payerName)}&am=${debtor.amount}&cu=INR&tn=${encodeURIComponent(bill.title)}`;

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#111111] flex flex-col justify-between p-4 selection:bg-[#D4FF00] selection:text-[#111111]">
      <div className="max-w-sm w-full mx-auto my-auto relative">
        <div className="absolute inset-0 bg-[#111111] translate-x-2 translate-y-2" />

        <div className="relative bg-white border-2 border-[#2D2D2D] overflow-hidden">
          <div className="h-2.5 receipt-jagged-top bg-[#111111] border-b-2 border-[#2D2D2D]" />

          <div className="bg-[#111111] text-white p-3 border-b-2 border-[#2D2D2D] flex items-center justify-between font-mono-tech">
            <div className="text-xs font-bold text-[#D4FF00] flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              <span>THERMAL RECEIPT</span>
            </div>
            <span className="text-[9px] bg-[#00E599] text-[#111111] font-extrabold px-1.5 py-0.2">
              1-TAP UPI
            </span>
          </div>

          <div className="p-4 space-y-3 font-mono-tech text-xs">
            <div className="flex items-center justify-between border-b border-dashed border-[#2D2D2D]/30 pb-2">
              <span className="font-bold">REF #{bill.id.slice(-6).toUpperCase()}</span>
              <span className={`text-[10px] font-extrabold px-1.5 py-0.2 border border-[#2D2D2D] ${
                debtor.status === 'paid' ? 'bg-[#00E599] text-[#111111]' : debtor.status === 'claimed_paid' ? 'bg-[#FFB800] text-[#111111]' : 'bg-[#FF4D00] text-white'
              }`}>
                {debtor.status === 'paid' ? '✓ SETTLED' : debtor.status === 'claimed_paid' ? '⏸ CLAIMED' : `D+${debtor.daysPending || 1} OVERDUE`}
              </span>
            </div>

            <div>
              <div className="text-[10px] text-[#111111]/60 uppercase font-bold">DUE TO {bill.payerName.toUpperCase()}:</div>
              <h2 className="font-display text-xl font-extrabold uppercase mt-0.5">{bill.title}</h2>
              <div className="text-[10px] text-[#111111]/60">TOTAL: ₹{bill.totalAmount} • {bill.createdAt}</div>
            </div>

            <div className="bg-[#F4F1EA] border border-[#2D2D2D] p-3 flex items-center justify-between">
              <div>
                <div className="text-[9px] uppercase text-[#111111]/70">DEBTOR: {debtor.name}</div>
                <div className="text-[10px] font-bold text-[#111111]">UPI: {bill.upiId}</div>
              </div>
              <div className="font-mono-tech text-3xl font-extrabold text-[#111111]">
                ₹{debtor.amount}
              </div>
            </div>

            {debtor.status !== 'paid' && (
              <a href={upiDeepLink} className="w-full brutal-btn bg-[#D4FF00] hover:bg-[#c5ed00] text-[#111111] border-2 border-[#2D2D2D] py-2.5 px-3 text-xs font-extrabold uppercase flex items-center justify-center gap-1.5">
                <Zap className="w-3.5 h-3.5 fill-[#111111]" />
                PAY ₹{debtor.amount} VIA UPI
              </a>
            )}

            {debtor.status === 'unpaid' && (
              <div className="pt-2 border-t border-dashed border-[#2D2D2D]/30 space-y-1.5">
                <input
                  type="text"
                  placeholder="Optional: UTR / note"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  className="w-full bg-[#F4F1EA] border border-[#2D2D2D] px-2.5 py-1 text-xs font-bold focus:outline-none"
                />
                <button
                  onClick={handleMarkPaid}
                  disabled={isSubmitting}
                  className="w-full brutal-btn bg-[#00E599] hover:bg-[#00c985] text-[#111111] border-2 border-[#2D2D2D] py-2 px-3 text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  {isSubmitting ? 'CONFIRMING...' : 'CONFIRM PAYMENT'}
                </button>
              </div>
            )}

            {debtor.status === 'claimed_paid' && (
              <div className="bg-[#FFF8D6] border border-[#2D2D2D] p-2.5 text-xs font-bold text-center">
                ⏸ PAYMENT CLAIMED // PENDING PAYER AUDIT
              </div>
            )}

            {debtor.status === 'paid' && (
              <div className="bg-[#00E599] border border-[#2D2D2D] p-2.5 text-xs font-extrabold text-center flex items-center justify-center gap-1.5">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>✓ RECONCILED &amp; CLEARED</span>
              </div>
            )}

            <div className="pt-2 border-t border-dashed border-[#2D2D2D]/30">
              <div className="flex justify-between items-center h-5 gap-0.5 overflow-hidden">
                {[2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 4, 1, 3, 1, 2, 4].map((w, i) => (
                  <div key={i} className="bg-[#111111] h-full" style={{ width: `${w * 2}px` }} />
                ))}
              </div>
              <div className="flex justify-between text-[9px] text-[#111111]/60 mt-0.5 uppercase font-bold">
                <span>BADGUY.</span>
                <span>DIRECT_UPI</span>
              </div>
            </div>
          </div>

          <div className="h-2.5 receipt-jagged-bottom bg-[#111111] border-t-2 border-[#2D2D2D]" />
        </div>
      </div>
    </div>
  );
}
