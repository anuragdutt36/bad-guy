import React from 'react';
import {
  Receipt,
  Check,
  Zap,
  UserPlus,
  ShieldCheck,
  Send
} from 'lucide-react';

export default function NewBillTab({
  payerProfile,
  setPayerProfile,
  contacts,
  selectedContactIds,
  setSelectedContactIds,
  newBillTitle,
  setNewBillTitle,
  newBillTotal,
  setNewBillTotal,
  splitMode,
  setSplitMode,
  includeSelfInSplit,
  setIncludeSelfInSplit,
  customAmounts,
  setCustomAmounts,
  settlementMode = "whatsapp_reply",
  setSettlementMode,
  newContactName,
  setNewContactName,
  newContactPhone,
  setNewContactPhone,
  onCreateBill,
  onAddContact
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* FORM: CREATE NEW EXPENSE */}
      <form
        onSubmit={onCreateBill}
        className="lg:col-span-7 bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] p-5 space-y-5"
      >
        <div className="border-b-2 border-[#2D2D2D] pb-2.5 flex items-center justify-between">
          <div>
            <span className="font-mono-tech text-[10px] font-extrabold bg-[#D4FF00] px-2 py-0.5 border border-[#2D2D2D]">
              TAB 02 // NEW EXPENSE
            </span>
            <h2 className="font-display text-2xl font-extrabold uppercase mt-1">
              LOG BILL &amp; DISPATCH NOTIFICATIONS
            </h2>
          </div>
          <Receipt className="w-7 h-7" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1">
              EXPENSE TITLE *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. October Wi-Fi & Electricity"
              value={newBillTitle}
              onChange={(e) => setNewBillTitle(e.target.value)}
              className="w-full bg-[#F4F1EA] border-2 border-[#2D2D2D] px-3 py-2 font-mono-tech text-xs font-bold focus:outline-none focus:bg-[#FFF8D6]"
            />
          </div>

          <div>
            <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1">
              TOTAL AMOUNT (₹ INR) *
            </label>
            <input
              type="number"
              required
              min="10"
              placeholder="e.g. 1800"
              inputMode="decimal"
              value={newBillTotal}
              onChange={(e) => setNewBillTotal(e.target.value)}
              className="w-full bg-[#F4F1EA] border-2 border-[#2D2D2D] px-3 py-2 font-mono-tech text-xs font-bold focus:outline-none focus:bg-[#FFF8D6]"
            />
          </div>
        </div>

        {/* PAYER PROFILE CONFIG */}
        <div className="bg-[#F4F1EA] p-3.5 border-2 border-[#2D2D2D] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-mono-tech text-[10px] font-extrabold uppercase mb-1">
                PAYER NAME *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Anurag Dutt"
                value={payerProfile.name || ''}
                onChange={(e) => setPayerProfile({ ...payerProfile, name: e.target.value })}
                className="w-full bg-white border border-[#2D2D2D] px-2.5 py-1.5 font-mono-tech text-xs font-bold focus:outline-none focus:bg-[#FFF8D6]"
              />
            </div>

            <div>
              <label className="block font-mono-tech text-[10px] font-extrabold uppercase mb-1">
                RECEIVING UPI VPA *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. name@okhdfcbank"
                value={payerProfile.upiId || ''}
                onChange={(e) => setPayerProfile({ ...payerProfile, upiId: e.target.value })}
                className="w-full bg-white border border-[#2D2D2D] px-2.5 py-1.5 font-mono-tech text-xs font-bold focus:outline-none focus:bg-[#FFF8D6]"
              />
            </div>

            <div>
              <label className="block font-mono-tech text-[10px] font-extrabold uppercase mb-1">
                PAYER PHONE (+91) *
              </label>
              <input
                type="tel"
                required
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                placeholder="9876543210"
                value={payerProfile.phone || ''}
                onChange={(e) => setPayerProfile({ ...payerProfile, phone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })}
                className="w-full bg-white border border-[#2D2D2D] px-2.5 py-1.5 font-mono-tech text-xs font-bold focus:outline-none focus:bg-[#FFF8D6]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#2D2D2D]/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[10px] text-[#111111]/70 uppercase">SPLIT:</span>
              <div className="flex gap-1.5">
                {['EQUAL', 'CUSTOM'].map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setSplitMode(m)}
                    className={`py-1.5 px-3.5 border border-[#2D2D2D] font-extrabold cursor-pointer text-xs transition ${
                      splitMode === m ? "bg-[#111111] text-[#D4FF00] shadow-[2px_2px_0px_#2D2D2D]" : "bg-white text-[#111111] hover:bg-[#e9e4d8]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-1.5 font-bold cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={includeSelfInSplit}
                onChange={(e) => setIncludeSelfInSplit(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#111111]"
              />
              Include self in split
            </label>
          </div>
        </div>

        {/* SELECT DEBTORS */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="font-mono-tech text-xs font-extrabold uppercase">
              SELECT DEBTORS ({selectedContactIds.length} SELECTED)
            </label>
            <a href="#add-contact-section" className="font-mono-tech text-[10px] font-extrabold text-[#111111] bg-[#D4FF00] hover:bg-[#c5ed00] border border-[#2D2D2D] px-2 py-0.5 shadow-[1px_1px_0px_#111111] sm:hidden flex items-center gap-1">
              + ADD FRIEND
            </a>
          </div>
          {contacts.length === 0 ? (
            <div className="p-3.5 bg-[#FFF8D6] border-2 border-dashed border-[#2D2D2D] font-mono-tech text-xs text-center space-y-2">
              <div className="font-bold text-[#111111]">NO CONTACTS IN DIRECTORY YET</div>
              <a href="#add-contact-section" className="inline-block brutal-btn bg-[#111111] text-[#D4FF00] px-3 py-1 font-extrabold text-[11px] uppercase">
                ↓ ADD CONTACT IN FORM BELOW
              </a>
            </div>
          ) : (
          <div className="space-y-1.5">
            {contacts.map((contact) => {
              const isChecked = selectedContactIds.includes(contact.id);
              const totalVal = parseFloat(newBillTotal) || 0;
              const div = includeSelfInSplit
                ? selectedContactIds.length + 1
                : Math.max(1, selectedContactIds.length);
              const previewEqual = isChecked ? Math.round(totalVal / div) : 0;

              return (
                <div
                  key={contact.id}
                  onClick={() => {
                    setSelectedContactIds((prev) =>
                      prev.includes(contact.id)
                        ? prev.filter((id) => id !== contact.id)
                        : [...prev, contact.id]
                    );
                  }}
                  className={`p-2.5 border-2 border-[#2D2D2D] flex items-center justify-between gap-2 cursor-pointer transition ${
                    isChecked ? 'bg-[#D4FF00]/25 shadow-[2px_2px_0px_#111111]' : 'bg-white opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-4 h-4 border-2 border-[#2D2D2D] flex items-center justify-center ${
                        isChecked ? 'bg-[#111111] text-[#D4FF00]' : 'bg-white'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <div>
                      <div className="font-display font-extrabold text-sm uppercase">
                        {contact.name}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[#111111]/70">
                        {contact.phone}
                      </div>
                    </div>
                  </div>

                  {isChecked && (
                    <div onClick={(e) => e.stopPropagation()}>
                      {splitMode === 'CUSTOM' ? (
                        <div className="flex items-center gap-1 bg-white border border-[#2D2D2D] px-1.5 py-0.5">
                          <span className="font-mono-tech text-xs font-bold">₹</span>
                          <input
                            type="number"
                            placeholder={String(previewEqual)}
                            value={customAmounts[contact.id] || ''}
                            onChange={(e) =>
                              setCustomAmounts({
                                ...customAmounts,
                                [contact.id]: e.target.value
                              })
                            }
                            className="w-16 font-mono-tech text-xs font-extrabold focus:outline-none"
                          />
                        </div>
                      ) : (
                        <span className="font-mono-tech text-xs font-extrabold bg-[#111111] text-[#D4FF00] px-2 py-0.5">
                          ₹{previewEqual}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* SETTLEMENT VERIFICATION MODE (2 BRUTAL CARDS) */}
        <div className="space-y-1.5">
          <label className="block font-mono-tech text-[11px] font-extrabold uppercase text-[#111111]">
            SETTLEMENT VERIFICATION MODE
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* OPTION 1: WHATSAPP REPLY */}
            <button
              type="button"
              id="settlement-mode-whatsapp"
              onClick={() => setSettlementMode && setSettlementMode('whatsapp_reply')}
              className={`p-3 border-2 border-[#2D2D2D] cursor-pointer transition text-left w-full ${
                settlementMode === 'whatsapp_reply'
                  ? 'bg-[#D4FF00] shadow-[3px_3px_0px_#111111]'
                  : 'bg-white hover:bg-[#F4F1EA] shadow-[2px_2px_0px_#111111]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono-tech text-[9px] font-extrabold px-1 border border-[#2D2D2D] bg-white text-[#111111]">
                  DEFAULT
                </span>
                <div className={`w-3.5 h-3.5 border border-[#2D2D2D] rounded-full flex items-center justify-center ${settlementMode === 'whatsapp_reply' ? 'bg-[#111111]' : 'bg-white'}`}>
                  {settlementMode === 'whatsapp_reply' && <div className="w-1.5 h-1.5 bg-[#D4FF00] rounded-full" />}
                </div>
              </div>
              <div className="font-display font-extrabold text-xs uppercase text-[#111111]">
                ⚡ WHATSAPP REPLY
              </div>
              <p className="font-mono-tech text-[10px] text-[#111111]/80 mt-0.5">
                Direct UPI link. Debtor replies "PAID" in chat.
              </p>
            </button>

            {/* OPTION 2: WEBSITE LOGIN */}
            <button
              type="button"
              id="settlement-mode-portal"
              onClick={() => setSettlementMode && setSettlementMode('website_login')}
              className={`p-3 border-2 border-[#2D2D2D] cursor-pointer transition text-left w-full ${
                settlementMode === 'website_login'
                  ? 'bg-[#D4FF00] shadow-[3px_3px_0px_#111111]'
                  : 'bg-white hover:bg-[#F4F1EA] shadow-[2px_2px_0px_#111111]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono-tech text-[9px] font-extrabold px-1 border border-[#2D2D2D] bg-[#FF4D00] text-white">
                  STRICT
                </span>
                <div className={`w-3.5 h-3.5 border border-[#2D2D2D] rounded-full flex items-center justify-center ${settlementMode === 'website_login' ? 'bg-[#111111]' : 'bg-white'}`}>
                  {settlementMode === 'website_login' && <div className="w-1.5 h-1.5 bg-[#D4FF00] rounded-full" />}
                </div>
              </div>
              <div className="font-display font-extrabold text-xs uppercase text-[#111111]">
                🌐 WEB PORTAL LOGIN
              </div>
              <p className="font-mono-tech text-[10px] text-[#111111]/80 mt-0.5">
                Debtor must sign into portal to settle and confirm.
              </p>
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="w-full brutal-btn bg-[#D4FF00] hover:bg-[#c5ed00] text-[#111111] border-2 border-[#2D2D2D] py-3 font-display text-base font-extrabold uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-[3px_3px_0px_#111111]"
        >
          <Send className="w-4 h-4 stroke-[2.5]" />
          LOCK RECEIPT &amp; DISPATCH
        </button>
      </form>

      {/* SIDEBAR: ADD CONTACT */}
      <div id="add-contact-section" className="lg:col-span-5 space-y-4">
        <form
          onSubmit={onAddContact}
          className="bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#111111] p-4 space-y-3 font-mono-tech text-xs"
        >
          <div className="flex items-center gap-2 border-b-2 border-[#2D2D2D] pb-2">
            <UserPlus className="w-4 h-4" />
            <h3 className="font-display text-base font-extrabold uppercase">
              + ADD CONTACT
            </h3>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1">
              FULL NAME
            </label>
            <input
              type="text"
              placeholder="e.g. Harsh Agarwal"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              className="w-full bg-[#F4F1EA] border border-[#2D2D2D] px-2.5 py-1.5 font-bold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1">
              WHATSAPP NUMBER (+91)
            </label>
            <input
              type="text"
              placeholder="+91 98765 11223"
              value={newContactPhone}
              onChange={(e) => setNewContactPhone(e.target.value)}
              className="w-full bg-[#F4F1EA] border border-[#2D2D2D] px-2.5 py-1.5 font-bold"
            />
          </div>
          <button
            type="submit"
            className="w-full brutal-btn bg-[#111111] text-[#D4FF00] border-2 border-[#2D2D2D] py-2 text-xs font-extrabold uppercase cursor-pointer"
          >
            + ADD TO DIRECTORY
          </button>
        </form>

        <div className="bg-[#FFF8D6] border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#111111] p-3.5 space-y-1.5 font-mono-tech text-xs">
          <div className="font-extrabold uppercase flex items-center gap-1.5 border-b border-[#2D2D2D]/30 pb-1 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00E599]" />
            DISPATCH PROTOCOL
          </div>
          <div className="text-[10px] text-[#111111]/85 space-y-1">
            <p>● D1: DIGITAL THERMAL RECEIPT SENT TO WHATSAPP</p>
            <p>● 10:00 IST: SCHEDULED AGING ESCALATION</p>
            <p>● 1-TAP UPI DEEP LINK EMBEDDED DIRECTLY</p>
          </div>
        </div>
      </div>
    </div>
  );
}
