import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  User,
  Zap,
  CreditCard,
  ShieldCheck,
  X,
  ArrowRight
} from 'lucide-react';

export default function ProfileSetupModal({
  isOpen,
  currentUser,
  payerProfile,
  onSave,
  onClose,
  canClose = true
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Sync initial state when opened
  useEffect(() => {
    if (isOpen) {
      setName(payerProfile?.name || currentUser?.name || '');
      const rawPhone = (payerProfile?.phone || currentUser?.phone || '').replace(/[^0-9]/g, '');
      setPhone(rawPhone.slice(-10));
      setUpiId(payerProfile?.upiId || currentUser?.defaultUpiId || '');
      setErrorMsg('');
    }
  }, [isOpen, payerProfile, currentUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = name.trim();
    const cleanDigits = phone.replace(/[^0-9]/g, '');

    if (!cleanName) {
      setErrorMsg('Please enter your name.');
      return;
    }

    if (cleanDigits.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    if (upiId.trim() && !upiId.includes('@')) {
      setErrorMsg('Please enter a valid UPI ID (e.g. name@okhdfcbank).');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        name: cleanName,
        phone: cleanDigits,
        defaultUpiId: upiId.trim()
      });
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto selection:bg-[#D4FF00] selection:text-[#111111]">
      <div className="relative bg-white border-4 border-[#2D2D2D] brutal-shadow-lg max-w-lg w-full overflow-hidden my-6">
        {/* JAGGED RECEIPT TOP */}
        <div className="h-3 receipt-jagged-top bg-[#111111] border-b-2 border-[#2D2D2D]" />

        {/* MODAL HEADER */}
        <div className="bg-[#111111] text-white p-5 border-b-2 border-[#2D2D2D]">
          <div className="flex items-center justify-between mb-2">
            <span className="bg-[#D4FF00] text-[#111111] px-2 py-0.5 font-mono-tech text-[10px] font-extrabold uppercase border border-[#2D2D2D] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#111111] animate-ping" />
              PAYER_PROFILE // ONBOARDING
            </span>
            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="bg-[#FF4D00] hover:bg-black text-white p-1 border border-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
            COMPLETE PROFILE // <span className="text-[#D4FF00]">REGISTER MOBILE NUMBER</span>
          </h2>
          <p className="font-mono-tech text-xs text-[#F4F1EA]/80 mt-1 uppercase tracking-wide">
            Enter your 10-digit WhatsApp mobile number to automatically synchronize shared expenses and receivables.
          </p>
        </div>

        {/* FORM BODY */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 bg-[#F4F1EA]">
          {errorMsg && (
            <div className="bg-[#FF4D00] text-white border-2 border-[#2D2D2D] p-3 font-mono-tech text-xs font-bold flex items-center gap-2">
              <span>⚠️</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* NAME FIELD */}
          <div>
            <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1.5 text-[#111111] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              YOUR FULL NAME *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Anurag Dutt"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-white border-2 border-[#2D2D2D] px-3.5 py-2.5 font-mono-tech text-xs font-bold text-[#111111] focus:outline-none focus:bg-[#FFF8D6] focus:border-[#2D2D2D]"
            />
            <p className="font-mono-tech text-[10px] text-[#111111]/70 mt-1 uppercase">
              Appears on WhatsApp receipts sent to participants: "Hey Aman, [Your Name] recorded..."
            </p>
          </div>

          {/* WHATSAPP PHONE NUMBER FIELD */}
          <div>
            <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1.5 text-[#111111] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#FF4D00]" />
                YOUR WHATSAPP NUMBER *
              </span>
              <span className="text-[10px] font-bold text-[#FF4D00] bg-white px-1.5 border border-[#2D2D2D]">
                10 DIGITS REQUIRED
              </span>
            </label>
            <div className="flex">
              <span className="inline-flex items-center px-3 bg-[#111111] text-[#D4FF00] border-2 border-r-0 border-[#2D2D2D] font-mono-tech text-xs font-extrabold select-none">
                +91
              </span>
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                className="w-full bg-white border-2 border-[#2D2D2D] px-3.5 py-2.5 font-mono-tech text-xs font-bold text-[#111111] tracking-wider focus:outline-none focus:bg-[#FFF8D6] focus:border-[#2D2D2D]"
              />
            </div>
            <p className="font-mono-tech text-[10px] text-[#111111]/70 mt-1 uppercase">
              ⚡ Crucial: Instant WhatsApp alerts will be delivered to this number when counterparties submit payment verification.
            </p>
          </div>

          {/* UPI ID FIELD (OPTIONAL / RECOMMENDED) */}
          <div>
            <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1.5 text-[#111111] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                DEFAULT RECEIVING UPI ID
              </span>
              <span className="text-[10px] text-[#111111]/60 font-semibold">RECOMMENDED</span>
            </label>
            <input
              type="text"
              placeholder="e.g. yourname@okhdfcbank"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="w-full bg-white border-2 border-[#2D2D2D] px-3.5 py-2.5 font-mono-tech text-xs font-bold text-[#111111] focus:outline-none focus:bg-[#FFF8D6] focus:border-[#2D2D2D]"
            />
            <p className="font-mono-tech text-[10px] text-[#111111]/70 mt-1 uppercase">
              Embedded into 1-tap UPI payment links for Google Pay, PhonePe &amp; Paytm.
            </p>
          </div>

          {/* SECURITY BADGE */}
          <div className="bg-white border-2 border-[#2D2D2D] p-3 flex items-start gap-2.5 font-mono-tech text-[11px] text-[#111111]/85">
            <ShieldCheck className="w-4 h-4 text-[#00E599] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#111111]">END-TO-END AUTOMATION: </span>
              Your details are safely stored on your scoped account and only used to generate receipts and deliver payment confirmation alerts.
            </div>
          </div>

          {/* SUBMIT BUTTON */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full brutal-btn bg-[#D4FF00] hover:bg-[#cbf500] text-[#111111] border-2 border-[#2D2D2D] py-3.5 px-4 font-mono-tech text-xs sm:text-sm font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-[#111111]" />
              <span>{isSaving ? 'SAVING PROFILE...' : 'SAVE & ARM SETTLE_OS'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="sm:w-auto px-4 py-2 border-2 border-[#2D2D2D] bg-white hover:bg-[#111111] hover:text-white font-mono-tech text-xs font-bold uppercase cursor-pointer"
              >
                LATER
              </button>
            )}
          </div>
        </form>

        {/* JAGGED RECEIPT BOTTOM */}
        <div className="h-3 receipt-jagged-bottom bg-[#111111] border-t-2 border-[#2D2D2D]" />
      </div>
    </div>
  );
}
