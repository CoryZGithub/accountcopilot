"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  Cloud,
  Cpu,
  PanelLeft,
  PanelRight,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { DemoAccount, HealthResponse, ProviderMode } from "@/lib/types";

interface HeaderBarProps {
  health: HealthResponse | null;
  healthLoading: boolean;
  backendError: string | null;
  onRetryConnection: () => void;
  accounts: DemoAccount[];
  activeAccount: DemoAccount | null;
  onSelectAccount: (account: DemoAccount) => void;
  providerMode: ProviderMode;
  onChangeProviderMode: (mode: ProviderMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  traceOpen: boolean;
  onToggleTrace: () => void;
  isStreaming: boolean;
}

function getPlanBadgeClasses(planTier: string): string {
  const tier = planTier.toLowerCase();
  if (tier.includes("enterprise")) {
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  }
  if (tier.includes("pro") || tier.includes("growth") || tier.includes("scale")) {
    return "bg-sky-50 text-sky-700 border-sky-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function getRoleBadgeClasses(role: string): string {
  const r = role.toLowerCase();
  if (r === "admin") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (r === "billing") {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export function HeaderBar({
  health,
  healthLoading,
  backendError,
  onRetryConnection,
  accounts,
  activeAccount,
  onSelectAccount,
  providerMode,
  onChangeProviderMode,
  sidebarOpen,
  onToggleSidebar,
  traceOpen,
  onToggleTrace,
  isStreaming,
}: HeaderBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const isBackendLiveConfigured =
    health !== null && health.llm_provider.toLowerCase() !== "mock";

  const providerLabel = (() => {
    if (backendError) return "Backend Offline";
    if (healthLoading && !health) return "Connecting…";
    if (!health) return "Checking API…";
    if (providerMode === "mock" || health.llm_provider.toLowerCase() === "mock") {
      return `Mock Mode (${health.llm_model})`;
    }
    return `${health.llm_provider} · ${health.llm_model}`;
  })();

  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4">
      {/* Left: Mobile Sidebar toggle + Brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle account snapshot sidebar"
          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-slate-600 transition-colors lg:hidden ${
            sidebarOpen
              ? "border-slate-300 bg-slate-100 text-slate-900"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
            <Cloud className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold tracking-tight text-slate-900">
                NimbusCloud
              </span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="hidden truncate text-sm font-medium text-slate-600 sm:inline">
                AccountCopilot
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-500 xl:block">
              Multi-Tenant Support &amp; Trace Console
            </p>
          </div>
        </div>

        {/* Backend Health & Provider Pill */}
        <div className="hidden items-center gap-1.5 md:flex">
          {backendError ? (
            <button
              type="button"
              onClick={onRetryConnection}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
              title={backendError}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Offline</span>
              <RefreshCw className="h-3 w-3" />
            </button>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
              title={
                health
                  ? `Service: ${health.service} • ${health.kb_chunks} KB chunks indexed`
                  : "Checking backend health"
              }
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health
                    ? providerMode === "mock" ||
                      health.llm_provider.toLowerCase() === "mock"
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                    : "animate-pulse bg-slate-400"
                }`}
              />
              <Cpu className="h-3 w-3 text-slate-400" />
              <span className="max-w-[180px] truncate">{providerLabel}</span>
              {health ? (
                <span className="hidden rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 ring-1 ring-slate-200 xl:inline">
                  {health.kb_chunks} KB
                </span>
              ) : null}
            </div>
          )}

          {/* Auto / Mock Provider Toggle */}
          {health && isBackendLiveConfigured ? (
            <div
              className="inline-flex rounded-md border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-medium"
              role="group"
              aria-label="LLM provider mode"
            >
              <button
                type="button"
                onClick={() => onChangeProviderMode("auto")}
                disabled={isStreaming}
                className={`rounded px-2 py-0.5 transition-colors ${
                  providerMode === "auto"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => onChangeProviderMode("mock")}
                disabled={isStreaming}
                className={`rounded px-2 py-0.5 transition-colors ${
                  providerMode === "mock"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Mock
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Right: Demo Account Switcher + Trace Inspector Toggle */}
      <div className="flex items-center gap-2">
        {/* Demo Account Switcher */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            disabled={accounts.length === 0 || isStreaming}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            className="inline-flex h-9 max-w-[260px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-left text-xs shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-[340px]"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            {activeAccount ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-semibold text-slate-900">
                  {activeAccount.org_name}
                </span>
                <span
                  className={`hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize sm:inline-block ${getPlanBadgeClasses(
                    activeAccount.plan_tier
                  )}`}
                >
                  {activeAccount.plan_tier}
                </span>
                <span
                  className={`hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase md:inline-block ${getRoleBadgeClasses(
                    activeAccount.role
                  )}`}
                >
                  {activeAccount.role}
                </span>
              </div>
            ) : (
              <span className="truncate text-slate-500">
                {backendError ? "No demo accounts" : "Loading tenants…"}
              </span>
            )}
            <ChevronDown
              className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && accounts.length > 0 ? (
            <div
              role="listbox"
              aria-label="Demo tenant accounts"
              className="absolute right-0 mt-1.5 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ring-1 ring-slate-950/5 sm:w-96"
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Switch Tenant Session
                </div>
                <span className="text-[10px] text-slate-500">
                  Resets chat &amp; Bearer token
                </span>
              </div>
              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto py-1">
                {accounts.map((acc) => {
                  const isSelected = activeAccount?.user_id === acc.user_id;
                  return (
                    <button
                      key={acc.user_id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setMenuOpen(false);
                        if (!isSelected) onSelectAccount(acc);
                      }}
                      className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "bg-slate-50"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                        {isSelected ? (
                          <Check className="h-4 w-4 text-slate-900" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            {acc.org_name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${getPlanBadgeClasses(
                              acc.plan_tier
                            )}`}
                          >
                            {acc.plan_tier}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${getRoleBadgeClasses(
                              acc.role
                            )}`}
                          >
                            {acc.role}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="truncate font-medium text-slate-700">
                            {acc.user_name}
                          </span>
                          <span>·</span>
                          <span className="truncate font-mono text-[10px]">
                            {acc.org_id}
                          </span>
                        </div>
                        {acc.summary ? (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                            {acc.summary}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Trace Inspector Toggle */}
        <button
          type="button"
          onClick={onToggleTrace}
          aria-pressed={traceOpen}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            traceOpen
              ? "border-slate-900 bg-slate-900 text-white shadow-2xs"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Trace Inspector</span>
          <PanelRight className="h-3.5 w-3.5 opacity-80" />
        </button>
      </div>
    </header>
  );
}
