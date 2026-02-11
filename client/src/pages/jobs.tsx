import { useQuery } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/lib/i18n";
import { FileAudio, Clock, RefreshCw, Plus, ArrowLeft } from "lucide-react";
import type { Job } from "@shared/schema";

interface JobsResponse {
  jobs: Job[];
  nextCursor: string | null;
}

function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Jobs() {
  const [, navigate] = useLocation();
  const { t } = useLanguage();

  const statusConfig: Record<string, { labelKey: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    queued: { labelKey: "queued", variant: "secondary" },
    uploading: { labelKey: "uploading", variant: "secondary" },
    normalizing: { labelKey: "normalizing", variant: "secondary" },
    transcribing: { labelKey: "transcribing", variant: "default" },
    transcribed: { labelKey: "transcribed", variant: "default" },
    translating: { labelKey: "translating", variant: "default" },
    done: { labelKey: "done", variant: "outline" },
    failed: { labelKey: "failed", variant: "destructive" },
  };

  const { data, isLoading, refetch, isRefetching } = useQuery<JobsResponse>({
    queryKey: ["/api/v1/jobs"],
    refetchInterval: 5000,
  });

  const jobs = data?.jobs || [];

  return (
    <div className="max-w-5xl w-full mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-slate-900 to-slate-600 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
            {t("allJobs")}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => refetch()}
            disabled={isRefetching}
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isRefetching ? "animate-spin" : ""}`} />
          </Button>
          <Button 
            onClick={() => navigate("/")} 
            className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
            data-testid="button-new-job"
          >
            <Plus className="w-4 h-4" />
            New
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80">
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="w-12 h-12 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                  <Skeleton className="h-6 w-20" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-16">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center mx-auto mb-4">
            <FileAudio className="w-10 h-10 text-slate-400" />
          </div>
          <h3 className="text-xl font-semibold mb-2">{t("noJobs")}</h3>
          <p className="text-muted-foreground mb-6">
            {t("createFirst")}
          </p>
          <Button 
            onClick={() => navigate("/")} 
            className="bg-gradient-to-r from-blue-600 to-indigo-600"
            data-testid="button-upload-first"
          >
            {t("uploadTitle")}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => {
            const status = statusConfig[job.status] || statusConfig.queued;
            return (
              <Card
                key={job.id}
                className="cursor-pointer backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/10"
                onClick={() => navigate(`/jobs/${job.id}`)}
                data-testid={`card-job-${job.id}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 flex items-center justify-center flex-shrink-0">
                      <FileAudio className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate" data-testid={`text-job-name-${job.id}`}>
                        {job.originalFilename || `Job ${job.id.slice(0, 8)}`}
                      </p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatDate(job.createdAt)}</span>
                        {job.audioMinutes && (
                          <>
                            <span className="mx-1">·</span>
                            <span>{job.audioMinutes} min</span>
                          </>
                        )}
                      </div>
                    </div>
                    <Badge variant={status.variant} data-testid={`badge-status-${job.id}`}>
                      {t(status.labelKey)}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
