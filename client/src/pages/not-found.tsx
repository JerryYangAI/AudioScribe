import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { Home, AlertCircle } from "lucide-react";

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] px-4">
      <div className="relative mb-8">
        <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center">
          <AlertCircle className="w-12 h-12 text-slate-400" />
        </div>
      </div>
      
      <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-slate-900 to-slate-600 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
        404
      </h1>
      
      <p className="text-xl text-muted-foreground mb-8">
        {t("pageNotFound")}
      </p>
      
      <Link href="/">
        <Button className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600" data-testid="button-go-home">
          <Home className="w-4 h-4" />
          {t("backToHome")}
        </Button>
      </Link>
    </div>
  );
}
