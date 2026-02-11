import { useState, useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { apiRequest } from "@/lib/queryClient";
import { Upload, FileAudio, Loader2, Mic, Languages, CheckCircle, Sparkles, Zap, Globe2 } from "lucide-react";

interface UploadResponse {
  gcsUri: string;
  originalFilename: string;
}

interface CreateJobResponse {
  jobId: string;
}

export default function Home() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const createJob = useMutation({
    mutationFn: async ({ gcsUri, filename }: { gcsUri: string; filename: string }) => {
      const res = await apiRequest("POST", "/api/v1/jobs", {
        gcsUri,
        originalFilename: filename,
        languageCode: "en-US",
        translateTo: "zh-CN",
      });
      return res.json() as Promise<CreateJobResponse>;
    },
  });

  const handleUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const uploadData = await new Promise<UploadResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const formData = new FormData();
        formData.append("file", selectedFile);
        
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const progress = Math.round((e.loaded / e.total) * 100);
            setUploadProgress(progress);
          }
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const response = JSON.parse(xhr.responseText);
              resolve(response);
            } catch {
              reject(new Error("Invalid response"));
            }
          } else {
            try {
              const error = JSON.parse(xhr.responseText);
              reject(new Error(error.error || `Upload failed: ${xhr.status}`));
            } catch {
              reject(new Error(`Upload failed: ${xhr.status}`));
            }
          }
        });

        xhr.addEventListener("error", () => reject(new Error("Upload failed")));
        xhr.open("POST", "/api/v1/uploads/proxy");
        xhr.send(formData);
      });

      const job = await createJob.mutateAsync({
        gcsUri: uploadData.gcsUri,
        filename: uploadData.originalFilename,
      });

      toast({
        title: t("success"),
        description: t("uploadSuccess"),
      });

      navigate(`/jobs/${job.jobId}`);
    } catch (error: any) {
      toast({
        title: t("error"),
        description: error.message || t("uploadFailed"),
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("audio/") || file.type === "video/mp4") {
        setSelectedFile(file);
      } else {
        toast({
          title: t("invalidFileType"),
          description: t("invalidFileTypeDesc"),
          variant: "destructive",
        });
      }
    }
  }, [toast, t]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)]">
      <section className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <div className="text-center mb-12 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-indigo-200/50 dark:border-indigo-800/50 mb-6">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <span className="text-sm font-medium bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              {t("appTagline")}
            </span>
          </div>
          
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold mb-6 leading-tight">
            <span className="bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 dark:from-white dark:via-slate-200 dark:to-white bg-clip-text text-transparent">
              {t("uploadTitle")}
            </span>
          </h1>
          
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            {t("uploadDescription")}
          </p>
        </div>

        <Card className="max-w-xl w-full backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-slate-200/50 dark:border-slate-700/50 shadow-2xl shadow-indigo-500/10">
          <CardContent className="p-8">
            <div
              className={`relative border-2 border-dashed rounded-2xl p-10 text-center transition-all duration-300 ${
                dragActive 
                  ? "border-indigo-500 bg-indigo-500/5 scale-[1.02]" 
                  : "border-slate-300 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-500/5"
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              data-testid="dropzone"
            >
              {selectedFile ? (
                <div className="space-y-4">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500 flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/30">
                    <FileAudio className="w-10 h-10 text-white" />
                  </div>
                  <div>
                    <p className="font-semibold text-lg" data-testid="text-filename">{selectedFile.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                  {!isUploading && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedFile(null)}
                      className="text-muted-foreground hover:text-destructive"
                      data-testid="button-remove-file"
                    >
                      {t("remove")}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center mx-auto">
                    <Upload className="w-10 h-10 text-slate-400" />
                  </div>
                  <div>
                    <p className="font-semibold text-lg">{t("dropzone")}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      MP4, M4A, MP3, WAV, FLAC
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="audio/*,video/mp4"
                    className="hidden"
                    id="file-input"
                    onChange={handleFileSelect}
                    data-testid="input-file"
                  />
                  <Button 
                    variant="outline" 
                    asChild 
                    className="border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/50"
                  >
                    <label htmlFor="file-input" className="cursor-pointer" data-testid="button-browse">
                      {t("browseFiles")}
                    </label>
                  </Button>
                </div>
              )}
            </div>

            {isUploading && (
              <div className="mt-6 space-y-3">
                <div className="flex justify-between text-sm font-medium">
                  <span className="text-muted-foreground">{t("uploading")}</span>
                  <span className="text-indigo-600 dark:text-indigo-400">{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" data-testid="progress-upload" />
              </div>
            )}

            {selectedFile && !isUploading && (
              <Button
                className="w-full mt-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:via-indigo-700 hover:to-purple-700 text-white shadow-lg shadow-indigo-500/30 transition-all duration-300 hover:shadow-indigo-500/50"
                size="lg"
                onClick={handleUpload}
                disabled={isUploading}
                data-testid="button-upload"
              >
                <Zap className="w-5 h-5 mr-2" />
                {t("startTranscription")}
              </Button>
            )}
          </CardContent>
        </Card>

        <div className="max-w-4xl w-full mt-16 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="group text-center p-6 rounded-2xl bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm border border-slate-200/50 dark:border-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/30 group-hover:scale-110 transition-transform">
              <Mic className="w-7 h-7 text-white" />
            </div>
            <h3 className="font-semibold text-lg mb-2">{t("featureSpeech")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("featureSpeechDesc")}
            </p>
          </div>
          
          <div className="group text-center p-6 rounded-2xl bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm border border-slate-200/50 dark:border-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-500/30 group-hover:scale-110 transition-transform">
              <Languages className="w-7 h-7 text-white" />
            </div>
            <h3 className="font-semibold text-lg mb-2">{t("featureTranslation")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("featureTranslationDesc")}
            </p>
          </div>
          
          <div className="group text-center p-6 rounded-2xl bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm border border-slate-200/50 dark:border-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-purple-500/30 group-hover:scale-110 transition-transform">
              <Globe2 className="w-7 h-7 text-white" />
            </div>
            <h3 className="font-semibold text-lg mb-2">{t("featureMultiFormat")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("featureMultiFormatDesc")}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
