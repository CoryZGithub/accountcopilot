import { useEffect, useState } from "react";
import Image from "next/image";
import { Activity, BookOpen, CircleHelp, Building2, Moon, SquarePen, Sun } from "lucide-react";
import type { DemoAccount, HealthResponse, ProviderMode } from "@/lib/types";
import { Dialog } from "./Dialog";
import mark from "@/app/icon.svg";

function ThemeToggle() {
  const [night, setNight] = useState(false);
  const [overridden, setOverridden] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    setNight(root.dataset.theme === "dark");
    if (overridden) return;
    try {
      const saved = localStorage.getItem("accountcopilot.theme");
      if (saved === "light" || saved === "dark") return;
    } catch {
      // Follow the device until a choice is made in this tab.
    }
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function followSystem() {
      root.dataset.theme = system.matches ? "dark" : "light";
      setNight(system.matches);
    }
    followSystem();
    system.addEventListener("change", followSystem);
    return () => system.removeEventListener("change", followSystem);
  }, [overridden]);

  function toggle() {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setOverridden(true);
    setNight(theme === "dark");
    try {
      localStorage.setItem("accountcopilot.theme", theme);
    } catch {
      // The theme still works for this visit without persistent storage.
    }
  }

  return (
    <button type="button" className="nav-button theme-toggle" onClick={toggle}
      aria-label="Night mode" aria-pressed={night} title={night ? "Switch to light mode" : "Switch to night mode"}>
      <Moon size={19} />
      <Sun size={19} />
    </button>
  );
}

interface HeaderBarProps {
  health: HealthResponse | null;
  activeAccount: DemoAccount | null;
  providerMode: ProviderMode;
  onChangeProviderMode: (mode: ProviderMode) => void;
  onOpenAccount: () => void;
  traceOpen: boolean;
  onToggleTrace: () => void;
  onClearChat: () => void;
  chatting: boolean;
  isStreaming: boolean;
}

export function HeaderBar({
  health,
  activeAccount,
  providerMode,
  onChangeProviderMode,
  onOpenAccount,
  traceOpen,
  onToggleTrace,
  onClearChat,
  chatting,
  isStreaming,
}: HeaderBarProps) {
  const [guide, setGuide] = useState(false);
  const live = activeAccount?.session_token && health && health.llm_provider !== "mock";
  const recorded = activeAccount && !activeAccount.session_token;
  const initials = activeAccount?.user_name
    .split(" ")
    .map((part) => part[0])
    .join("");

  return (
    <header className="topbar">
      <div className="brand">
        <Image src={mark} width={38} height={35} alt="" priority />
        AccountCopilot
        <span className="demo-tag">Demo</span>
      </div>
      <div className="top-actions">
        {chatting && (
          <button
            onClick={onClearChat}
            className="nav-button"
            aria-label="New chat"
            title="New chat"
          >
            <SquarePen size={17} />
            <span>New chat</span>
          </button>
        )}
        <button
          onClick={() => setGuide(true)}
          className="nav-button"
          aria-label="How it works"
          title="How it works"
        >
          <CircleHelp size={18} />
          <span>How it works</span>
        </button>
        <button
          onClick={onToggleTrace}
          className="nav-button trace-toggle"
          aria-label="Trace inspector"
          title="Trace inspector"
          aria-expanded={traceOpen}
        >
          <Activity size={18} />
          <span>Trace inspector</span>
        </button>
        <ThemeToggle />
        <div className="avatar-wrap">
          <button
            className="avatar"
            disabled={!activeAccount}
            onClick={onOpenAccount}
            aria-label="View account details"
            title={activeAccount?.user_name || "Demo account"}
          >
            {initials || "…"}
          </button>
        </div>
      </div>
      {guide && (
        <Dialog title="How this demo works" onClose={() => setGuide(false)}>
          <div className="guide overflow-y-auto p-6 text-sm leading-relaxed text-slate-600">
            <p>
              AccountCopilot supports NimbusCloud, a fictional service that stores data and runs
              processing jobs for apps. Try it as a customer using sample data.
            </p>
            <section>
              <Building2 />
              <div>
                <h3>Choose a demo account</h3>
                Use the company name in the message box to switch customers. Each has its own plan,
                invoices and permissions. Switching starts a fresh chat.
              </div>
            </section>
            <section>
              <BookOpen />
              <div>
                <h3>Ask a question</h3>
                {recorded ? "Pick an example question." : "Pick an example or type your own."}
                {" "}Open a citation to read the original help article.
              </div>
            </section>
            <section>
              <Activity />
              <div>
                <h3>Follow the answer</h3>
                Open the trace inspector to see which records and documents the assistant checked,
                what it blocked and how long it took.
              </div>
            </section>
            <div className="mt-5 rounded-xl bg-slate-50 p-4">
              <h3>Response mode</h3>
              {live && (
                <select
                  className="my-2 w-full rounded-lg border border-slate-300 bg-white p-2"
                  aria-label="Response mode"
                  value={providerMode}
                  onChange={(e) => onChangeProviderMode(e.target.value as ProviderMode)}
                  disabled={isStreaming}
                >
                  <option value="auto">Live AI</option>
                  <option value="mock">Simulated</option>
                </select>
              )}
              {recorded
                ? "These examples replay the server’s answers and traces from a sample database. Free-form questions require the live server."
                : !health
                ? "Ask about the selected sample account or try a suggested question."
                : live && providerMode === "auto"
                  ? "Live replies use an external model. Only use sample information. The demo can fall back to simulated replies."
                  : "Simulated replies use local rules. Account lookups, document searches and permission checks still run on the server."}
            </div>
          </div>
        </Dialog>
      )}
    </header>
  );
}
