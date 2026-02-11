import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useParams, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  ArrowLeft,
  Download,
  RefreshCw,
  Clock,
  AlertCircle,
  CheckCircle,
  Loader2,
  Copy,
  FileAudio,
  Sparkles,
} from "lucide-react";
import type { Job, TranscriptSegment } from "@shared/schema";

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return `${hours.toString().padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { t } = useLanguage();

  const statusConfig: Record<string, { labelKey: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
    queued: { labelKey: "queued", variant: "secondary", icon: Clock },
    uploading: { labelKey: "uploading", variant: "secondary", icon: Loader2 },
    normalizing: { labelKey: "normalizing", variant: "secondary", icon: Loader2 },
    transcribing: { labelKey: "transcribing", variant: "default", icon: Loader2 },
    transcribed: { labelKey: "transcribed", variant: "default", icon: CheckCircle },
    translating: { labelKey: "translating", variant: "default", icon: Loader2 },
    done: { labelKey: "done", variant: "outline", icon: CheckCircle },
    failed: { labelKey: "failed", variant: "destructive", icon: AlertCircle },
  };

  const { data: job, isLoading, refetch } = useQuery<Job>({
    queryKey: ["/api/v1/jobs", id],
    refetchInterval: (query) => {
      const job = query.state.data as Job | undefined;
      if (job && ["done", "failed"].includes(job.status)) {
        return false;
      }
      return 3000;
    },
  });

  const retryMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/v1/jobs/${id}/retry`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/jobs", id] });
      toast({
        title: t("retryStarted"),
        description: t("retryStartedDesc"),
      });
    },
    onError: (error: any) => {
      toast({
        title: t("retryFailed"),
        description: error.message || t("retryFailed"),
        variant: "destructive",
      });
    },
  });

  const handleDownload = (type: "en" | "zh" | "bilingual") => {
    window.open(`/api/v1/jobs/${id}/download?type=${type}&format=txt`, "_blank");
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: t("copied"),
        description: t("copiedToClipboard"),
      });
    } catch {
      toast({
        title: t("copyFailed"),
        description: t("copyFailedDesc"),
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl w-full mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/jobs">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <AlertCircle className="w-16 h-16 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold mb-4">{t("jobNotFound")}</h2>
        <Button onClick={() => navigate("/jobs")} data-testid="button-back-to-jobs">
          {t("backToHome")}
        </Button>
      </div>
    );
  }

  const status = statusConfig[job.status] || statusConfig.queued;
  const StatusIcon = status.icon;
  const segments = (job.segmentsJson as TranscriptSegment[]) || [];
  const isProcessing = ["queued", "uploading", "normalizing", "transcribing", "transcribed", "translating"].includes(job.status);

  return (
    <div className="max-w-5xl w-full mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Link href="/jobs">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <FileAudio className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold" data-testid="text-job-title">
                {job.originalFilename || `Job ${job.id.slice(0, 8)}`}
              </h1>
              <p className="text-sm text-muted-foreground">{formatDate(job.createdAt)}</p>
            </div>
          </div>
        </div>
        <Badge variant={status.variant} className="gap-1.5 px-3 py-1" data-testid="badge-status">
          <StatusIcon className={`w-4 h-4 ${isProcessing ? "animate-spin" : ""}`} />
          {t(status.labelKey)}
        </Badge>
      </div>

      {job.status === "failed" && job.errorMessage && (
        <Card className="border-destructive/50 bg-destructive/5 backdrop-blur-sm">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium text-destructive">{t("error")}</p>
              <p className="text-sm text-muted-foreground" data-testid="text-error">
                {job.errorMessage}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => retryMutation.mutate()}
              disabled={retryMutation.isPending}
              data-testid="button-retry"
            >
              {retryMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span className="ml-2">{t("retry")}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {isProcessing && (
        <Card className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50">
          <CardContent className="p-12 text-center">
            <div className="relative w-20 h-20 mx-auto mb-6">
              <div className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 animate-spin" style={{ animationDuration: "3s" }} />
              <div className="absolute inset-1 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-indigo-500" />
              </div>
            </div>
            <h3 className="text-xl font-semibold mb-2">{t("processing")}</h3>
            <p className="text-muted-foreground">
              {job.status === "normalizing" && t("convertingAudio")}
              {job.status === "transcribing" && t("transcribingAudio")}
              {job.status === "translating" && t("translatingText")}
              {job.status === "queued" && t("waitingToStart")}
              {job.status === "transcribed" && t("preparingTranslation")}
            </p>
          </CardContent>
        </Card>
      )}

      {(job.normalizedGcsUri || job.gcsInputUri) && (
        <Card className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("fileInfo")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex gap-2">
              <span className="text-muted-foreground min-w-[100px]">{t("originalFile")}:</span>
              <span className="font-mono text-xs break-all" data-testid="text-original-uri">
                {job.gcsInputUri}
              </span>
            </div>
            {job.normalizedGcsUri && (
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[100px]">{t("normalizedFile")}:</span>
                <span className="font-mono text-xs break-all" data-testid="text-normalized-uri">
                  {job.normalizedGcsUri}
                </span>
              </div>
            )}
            {job.normalizationLog && (
              <details className="mt-2">
                <summary className="cursor-pointer text-muted-foreground">FFmpeg Log</summary>
                <pre className="mt-2 p-2 bg-muted rounded text-xs overflow-x-auto max-h-32" data-testid="text-normalization-log">
                  {job.normalizationLog}
                </pre>
              </details>
            )}
          </CardContent>
        </Card>
      )}

      {job.status === "done" && (
        <>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              {job.audioMinutes && <span>{job.audioMinutes} {t("minutes")}</span>}
              {job.enCharCount && <span>{job.enCharCount.toLocaleString()} EN {t("characters")}</span>}
              {job.zhCharCount && <span>{job.zhCharCount.toLocaleString()} ZH {t("characters")}</span>}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownload("en")}
                className="gap-2"
                data-testid="button-download-en"
              >
                <Download className="w-4 h-4" />
                {t("english")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownload("zh")}
                className="gap-2"
                data-testid="button-download-zh"
              >
                <Download className="w-4 h-4" />
                {t("chinese")}
              </Button>
              <Button
                size="sm"
                onClick={() => handleDownload("bilingual")}
                className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600"
                data-testid="button-download-bilingual"
              >
                <Download className="w-4 h-4" />
                {t("bilingual")}
              </Button>
            </div>
          </div>

          <Tabs defaultValue="bilingual" className="w-full">
            <TabsList className="w-full justify-start bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm">
              <TabsTrigger value="bilingual" data-testid="tab-bilingual">{t("bilingual")}</TabsTrigger>
              <TabsTrigger value="english" data-testid="tab-english">{t("english")}</TabsTrigger>
              <TabsTrigger value="chinese" data-testid="tab-chinese">{t("chinese")}</TabsTrigger>
            </TabsList>

            <TabsContent value="bilingual" className="mt-4">
              <Card className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50">
                <CardHeader className="pb-2 flex-row items-center justify-between gap-4">
                  <CardTitle className="text-base">{t("bilingual")}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const text = segments
                        .map((s) => `[${formatTime(s.startMs)}] ${s.speaker || ""}\nEN: ${s.text}\nZH: ${s.translatedText || ""}`)
                        .join("\n\n");
                      copyToClipboard(text || job.transcriptEnText + "\n\n" + job.transcriptZhText || "");
                    }}
                    data-testid="button-copy-bilingual"
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] pr-4">
                    {segments.length > 0 ? (
                      <div className="space-y-6">
                        {segments.map((segment, i) => (
                          <div key={i} className="space-y-2" data-testid={`segment-${i}`}>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">{formatTime(segment.startMs)}</span>
                              {segment.speaker && (
                                <Badge variant="secondary" className="text-xs">
                                  {segment.speaker}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm">{segment.text}</p>
                            <p className="text-sm text-muted-foreground">{segment.translatedText}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div>
                          <p className="text-sm font-medium mb-2">{t("english")}:</p>
                          <p className="text-sm whitespace-pre-wrap">{job.transcriptEnText}</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium mb-2">{t("chinese")}:</p>
                          <p className="text-sm whitespace-pre-wrap">{job.transcriptZhText}</p>
                        </div>
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="english" className="mt-4">
              <Card className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50">
                <CardHeader className="pb-2 flex-row items-center justify-between gap-4">
                  <CardTitle className="text-base">{t("transcriptEnglish")}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(job.transcriptEnText || "")}
                    data-testid="button-copy-english"
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] pr-4">
                    {segments.length > 0 ? (
                      <div className="space-y-4">
                        {segments.map((segment, i) => (
                          <div key={i} className="space-y-1">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">{formatTime(segment.startMs)}</span>
                              {segment.speaker && (
                                <Badge variant="secondary" className="text-xs">
                                  {segment.speaker}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm">{segment.text}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm whitespace-pre-wrap">{job.transcriptEnText}</p>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="chinese" className="mt-4">
              <Card className="backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50">
                <CardHeader className="pb-2 flex-row items-center justify-between gap-4">
                  <CardTitle className="text-base">{t("transcriptChinese")}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(job.transcriptZhText || "")}
                    data-testid="button-copy-chinese"
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] pr-4">
                    {segments.length > 0 ? (
                      <div className="space-y-4">
                        {segments.map((segment, i) => (
                          <div key={i} className="space-y-1">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">{formatTime(segment.startMs)}</span>
                              {segment.speaker && (
                                <Badge variant="secondary" className="text-xs">
                                  {segment.speaker}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm">{segment.translatedText}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm whitespace-pre-wrap">{job.transcriptZhText}</p>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
