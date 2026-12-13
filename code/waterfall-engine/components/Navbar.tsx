"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Database, Layers, UploadCloud, Sliders, PlayCircle, ShieldCheck } from "lucide-react";

export function Navbar() {
  const pathname = usePathname();

  const links = [
    { href: "/dashboard", label: "Dashboard", icon: Layers },
    { href: "/import", label: "Batch Enrichment", icon: UploadCloud },
    { href: "/runs", label: "Run History", icon: PlayCircle },
    { href: "/policies", label: "Waterfall Policies", icon: Sliders },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-8">
          <Link href="/dashboard" className="flex items-center space-x-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-500 to-fuchsia-500 flex items-center justify-center p-[2px] shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-transform">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Database className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                WATERFALL<span className="text-cyan-400 font-extrabold">.ENGINE</span>
              </span>
              <span className="block text-[10px] uppercase tracking-widest text-slate-400 font-medium -mt-1">
                GTM Data Orchestrator
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center space-x-1">
            {links.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? "bg-slate-800/90 text-cyan-400 border border-slate-700/60 shadow-sm"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>DEMO MODE</span>
          </div>

          <div className="hidden lg:flex items-center space-x-1 px-3 py-1.5 rounded-full border border-slate-800 bg-slate-900/60 text-slate-400 text-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 mr-1" />
            <span>Field Provenance Active</span>
          </div>
        </div>
      </div>
    </header>
  );
}
