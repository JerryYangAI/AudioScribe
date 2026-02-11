import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LanguageSwitcher } from "./language-switcher";
import { AnimatedBackground } from "./animated-background";
import { useLanguage } from "@/lib/i18n";
import { Sparkles } from "lucide-react";
import logoImage from "@assets/generated_images/high-tech_audio_transcription_logo.png";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { t } = useLanguage();
  const [location] = useLocation();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 relative overflow-hidden">
      <AnimatedBackground />
      
      <header className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md bg-white/70 dark:bg-slate-900/70 border-b border-slate-200/50 dark:border-slate-700/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-3 group" data-testid="link-home">
              <div className="relative">
                <img 
                  src={logoImage} 
                  alt="AudioScribe Logo" 
                  className="w-10 h-10 rounded-xl shadow-lg shadow-indigo-500/30 group-hover:shadow-indigo-500/50 transition-shadow object-cover"
                />
                <Sparkles className="absolute -top-1 -right-1 w-4 h-4 text-yellow-400 animate-pulse" />
              </div>
              <div className="flex flex-col">
                <span className="text-xl font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
                  {t("appName")}
                </span>
                <span className="text-xs text-muted-foreground hidden sm:block">
                  {t("appTagline")}
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-2">
              <Link 
                href="/jobs" 
                className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                  location === "/jobs" 
                    ? "bg-accent text-accent-foreground" 
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                }`}
                data-testid="link-jobs"
              >
                {t("allJobs")}
              </Link>
              <LanguageSwitcher />
            </nav>
          </div>
        </div>
      </header>

      <main className="relative z-10 pt-16 min-h-screen">
        {children}
      </main>
    </div>
  );
}
