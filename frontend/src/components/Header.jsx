import React from 'react';
import {
  Zap,
  Radio,
  Receipt,
  Plus,
  LogOut,
  ShieldCheck,
  Smartphone
} from 'lucide-react';

export default function Header({
  currentUser,
  onLogout,
  payerProfile,
  setPayerProfile,
  metrics,
  activeTab,
  setActiveTab,
  onRunCron,
  isRunningCron,
  onOpenProfileModal
}) {
  const tabs = [
    { id: 'LEDGER', label: '01 // MY LEDGER', icon: Receipt },
    { id: 'NEW_BILL', label: '02 // + SPLIT BILL', icon: Plus }
  ];

  return (
    <>
      {/* TOP DOT-MATRIX SYSTEM TICKER */}
      <div className="bg-[#111111] text-[#F4F1EA] border-b-2 border-[#2D2D2D] overflow-hidden py-1.5 px-3">
        <div className="flex items-center justify-between gap-4 max-w-7xl mx-auto font-mono-tech text-xs tracking-wider">
          <div className="flex items-center gap-2 shrink-0 bg-[#D4FF00] text-[#111111] px-2 py-0.5 text-[10px] font-extrabold uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-[#111111] animate-ping" />
            ENGINE: ACTIVE
          </div>
          <div className="overflow-hidden w-full text-[#D4FF00]/90 text-[11px]">
            <div className="animate-ticker">
              <span>
                DAILY DISPATCH: 10:00 IST // BADGUY. EXPENSE ENGINE // 1-TAP UPI PROTOCOL // ZERO-FRICTION RECOVERY //&nbsp;
              </span>
              <span>
                DAILY DISPATCH: 10:00 IST // BADGUY. EXPENSE ENGINE // 1-TAP UPI PROTOCOL // ZERO-FRICTION RECOVERY //&nbsp;
              </span>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-3 shrink-0 text-[10px] text-[#F4F1EA]/70">
            <span>UPTIME: 99.98%</span>
            <span>•</span>
            <span>AES-256</span>
          </div>
        </div>
      </div>

      <header className="max-w-7xl mx-auto px-4 pt-5 pb-2">
        {/* AUTHENTICATED USER SESSION STRIP */}
        {currentUser && (
          <div className="mb-4 bg-white border-2 border-[#2D2D2D] shadow-[4px_4px_0px_#2D2D2D] p-3 flex flex-wrap items-center justify-between gap-3">
            {/* LEFT: CLEAN USER PROFILE PILL */}
            <div className="flex items-center gap-3">
              {currentUser.avatar || currentUser.picture ? (
                <img
                  src={currentUser.avatar || currentUser.picture}
                  alt={currentUser.name || 'User'}
                  className="w-9 h-9 rounded-full border-2 border-[#2D2D2D] object-cover"
                />
              ) : (
                <div className="w-9 h-9 bg-[#2D2D2D] text-[#D4FF00] flex items-center justify-center font-mono-tech font-extrabold text-sm border-2 border-[#2D2D2D]">
                  {currentUser.name ? currentUser.name[0].toUpperCase() : 'U'}
                </div>
              )}
              <div className="font-mono-tech text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-[#111111] text-sm uppercase">
                    {currentUser.name}
                  </span>
                  {currentUser.isPhoneVerified && (
                    <span className="bg-[#00E599] text-[#111111] px-2 py-0.5 border border-[#2D2D2D] text-[10px] font-extrabold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#111111]" />
                      VERIFIED
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: CLEAN USER ACTIONS */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="brutal-btn bg-white hover:bg-[#D4FF00] text-[#111111] border-2 border-[#2D2D2D] px-2 sm:px-2.5 py-1.5 sm:py-1 font-mono-tech text-[11px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#FF4D00] shrink-0" />
                <span className="truncate">{currentUser?.isPhoneVerified ? "CHANGE PHONE" : "VERIFY PHONE"}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="brutal-btn bg-[#FF4D00] hover:bg-[#2D2D2D] hover:text-[#D4FF00] text-white border-2 border-[#2D2D2D] px-3 py-1.5 sm:py-1 font-mono-tech text-[11px] sm:text-xs font-extrabold uppercase flex items-center justify-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                <span>LOGOUT</span>
              </button>
            </div>
          </div>
        )}

        {/* HERO TITLE & LIVE METRICS SCOREBOARD */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b-2 border-[#2D2D2D] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 bg-[#2D2D2D] text-white px-2.5 py-0.5 font-mono-tech text-[10px] font-bold mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4FF00] animate-pulse" />
              <span className="text-[#D4FF00]">AUTONOMOUS DEBT RECOVERY</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tighter uppercase leading-none">
              BADGUY<span className="text-[#FF4D00]">.</span>
            </h1>
            <p className="mt-2 text-xs sm:text-sm font-mono-tech uppercase font-bold text-[#111111]/75 max-w-xl">
              AUTONOMOUS EXPENSE SETTLEMENT // 1-TAP UPI THERMAL RECEIPTS // ZERO-FRICTION RECOVERY
            </p>
          </div>

          {/* COMPACT METRICS GRID */}
          <div className={`grid ${metrics.totalYouOwe > 0 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} gap-2 sm:gap-2.5 shrink-0`}>
            {metrics.totalYouOwe > 0 && (
              <div className="bg-[#FF4D00] text-white border-2 border-[#2D2D2D] shadow-[2px_2px_0px_#2D2D2D] sm:shadow-[3px_3px_0px_#2D2D2D] p-2 sm:p-2.5">
                <div className="font-mono-tech text-[8px] sm:text-[9px] font-extrabold uppercase text-white/90 truncate">
                  PAYABLES
                </div>
                <div className="font-mono-tech text-base sm:text-xl font-extrabold text-[#D4FF00]">
                  ₹{metrics.totalYouOwe}
                </div>
                <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold mt-0.5 text-white truncate">
                  ⚡ 1-TAP PAY
                </div>
              </div>
            )}

            <div className="bg-white border-2 border-[#2D2D2D] shadow-[2px_2px_0px_#2D2D2D] sm:shadow-[3px_3px_0px_#2D2D2D] p-2 sm:p-2.5">
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold uppercase text-[#111111]/60 truncate">
                RECEIVABLES
              </div>
              <div className="font-mono-tech text-base sm:text-xl font-extrabold text-[#FF4D00]">
                ₹{metrics.totalOwedToYou}
              </div>
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold mt-0.5 flex items-center gap-1 truncate">
                <Radio className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-[#FF4D00] animate-pulse shrink-0" />
                <span>{metrics.activeBotsCount} ACTIVE</span>
              </div>
            </div>

            <div className="bg-[#FFF8D6] border-2 border-[#2D2D2D] shadow-[2px_2px_0px_#2D2D2D] sm:shadow-[3px_3px_0px_#2D2D2D] p-2 sm:p-2.5">
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold uppercase text-[#111111]/60 truncate">
                AUDIT QUEUE
              </div>
              <div className="font-mono-tech text-base sm:text-xl font-extrabold text-[#111111]">
                ₹{metrics.waitingVerification}
              </div>
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold mt-0.5 text-[#111111]/80 truncate">
                AWAITING CHECK
              </div>
            </div>

            <div className="bg-[#00E599] border-2 border-[#2D2D2D] shadow-[2px_2px_0px_#2D2D2D] sm:shadow-[3px_3px_0px_#2D2D2D] p-2 sm:p-2.5">
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold uppercase text-[#111111]/80 truncate">
                SETTLED
              </div>
              <div className="font-mono-tech text-base sm:text-xl font-extrabold text-[#111111]">
                ₹{metrics.totalSettled}
              </div>
              <div className="font-mono-tech text-[8px] sm:text-[9px] font-bold mt-0.5 text-[#111111] truncate">
                ✓ CLEARED
              </div>
            </div>
          </div>
        </div>

        {/* PAYER CONFIG & TRIGGER BAR */}
        <div className="mt-3 bg-white border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#2D2D2D] p-2.5 sm:p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-3 font-mono-tech text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
            <div className="flex items-center gap-1.5 bg-[#F4F1EA] border border-[#2D2D2D] px-2.5 py-1.5">
              <span className="font-bold text-[#111111]/70 text-[10px] shrink-0">PAYER:</span>
              <input
                type="text"
                value={payerProfile.name || ''}
                onChange={(e) => setPayerProfile({ ...payerProfile, name: e.target.value })}
                className="bg-transparent font-bold focus:outline-none w-full text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-[#F4F1EA] border border-[#2D2D2D] px-2.5 py-1.5">
              <span className="font-bold text-[#111111]/70 text-[10px] shrink-0">UPI VPA:</span>
              <input
                type="text"
                value={payerProfile.upiId || ''}
                onChange={(e) => setPayerProfile({ ...payerProfile, upiId: e.target.value })}
                className="bg-transparent font-bold text-[#111111] focus:outline-none w-full text-xs"
                placeholder="id@bank"
              />
            </div>
          </div>

          <button
            onClick={onRunCron}
            disabled={isRunningCron}
            className="w-full md:w-auto brutal-btn bg-[#D4FF00] hover:bg-[#c8f000] text-[#111111] border-2 border-[#2D2D2D] py-2 px-3 sm:px-3.5 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-[2px_2px_0px_#2D2D2D]"
          >
            <Zap className={`w-3.5 h-3.5 fill-[#111111] ${isRunningCron ? 'animate-spin' : ''}`} />
            {isRunningCron ? 'DISPATCHING...' : '⚡ RUN 10:00 IST DISPATCH NOW'}
          </button>
        </div>

        {/* TWO STREAMLINED TABS ONLY */}
        <div className="mt-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`brutal-btn px-2.5 sm:px-4 py-2.5 border-2 border-[#2D2D2D] font-mono-tech text-[11px] sm:text-sm font-extrabold flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 cursor-pointer shadow-[3px_3px_0px_#2D2D2D] transition ${
                  active
                    ? 'bg-[#111111] text-[#D4FF00]'
                    : 'bg-white text-[#111111] hover:bg-[#e9e4d8]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>
    </>
  );
}
