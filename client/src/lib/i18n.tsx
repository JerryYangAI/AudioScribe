import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export type Language = "en" | "zh" | "ja";

interface Translations {
  [key: string]: {
    en: string;
    zh: string;
    ja: string;
  };
}

const translations: Translations = {
  appName: {
    en: "AudioScribe",
    zh: "AudioScribe",
    ja: "AudioScribe",
  },
  appTagline: {
    en: "AI-Powered Audio Transcription & Translation",
    zh: "AI驱动的音频转录与翻译",
    ja: "AI音声文字起こし＆翻訳",
  },
  uploadTitle: {
    en: "Upload Audio or Video File",
    zh: "上传音频或视频文件",
    ja: "音声・動画ファイルをアップロード",
  },
  uploadDescription: {
    en: "Supports MP4, M4A, MP3, WAV, FLAC • Max 500MB",
    zh: "支持 MP4、M4A、MP3、WAV、FLAC • 最大500MB",
    ja: "MP4、M4A、MP3、WAV、FLAC対応 • 最大500MB",
  },
  dropzone: {
    en: "Click to upload or drag and drop",
    zh: "点击上传或拖拽文件",
    ja: "クリックまたはドラッグ＆ドロップ",
  },
  uploading: {
    en: "Uploading...",
    zh: "上传中...",
    ja: "アップロード中...",
  },
  uploaded: {
    en: "Uploaded",
    zh: "已上传",
    ja: "アップロード完了",
  },
  transcriptionSettings: {
    en: "Transcription Settings",
    zh: "转录设置",
    ja: "文字起こし設定",
  },
  sourceLanguage: {
    en: "Source Language",
    zh: "源语言",
    ja: "元の言語",
  },
  translateTo: {
    en: "Translate To",
    zh: "翻译目标语言",
    ja: "翻訳先言語",
  },
  speakerDetection: {
    en: "Speaker Detection",
    zh: "说话人检测",
    ja: "話者検出",
  },
  minSpeakers: {
    en: "Min Speakers",
    zh: "最少说话人",
    ja: "最小話者数",
  },
  maxSpeakers: {
    en: "Max Speakers",
    zh: "最多说话人",
    ja: "最大話者数",
  },
  startTranscription: {
    en: "Start Transcription",
    zh: "开始转录",
    ja: "文字起こしを開始",
  },
  processing: {
    en: "Processing...",
    zh: "处理中...",
    ja: "処理中...",
  },
  viewAllJobs: {
    en: "View All Jobs",
    zh: "查看所有任务",
    ja: "すべてのジョブを見る",
  },
  recentJobs: {
    en: "Recent Jobs",
    zh: "最近的任务",
    ja: "最近のジョブ",
  },
  status: {
    en: "Status",
    zh: "状态",
    ja: "ステータス",
  },
  queued: {
    en: "Queued",
    zh: "排队中",
    ja: "キュー待ち",
  },
  normalizing: {
    en: "Normalizing Audio",
    zh: "音频格式转换中",
    ja: "音声正規化中",
  },
  transcribing: {
    en: "Transcribing",
    zh: "转录中",
    ja: "文字起こし中",
  },
  transcribed: {
    en: "Transcribed",
    zh: "转录完成",
    ja: "文字起こし完了",
  },
  translating: {
    en: "Translating",
    zh: "翻译中",
    ja: "翻訳中",
  },
  done: {
    en: "Completed",
    zh: "已完成",
    ja: "完了",
  },
  failed: {
    en: "Failed",
    zh: "失败",
    ja: "失敗",
  },
  retry: {
    en: "Retry",
    zh: "重试",
    ja: "再試行",
  },
  download: {
    en: "Download",
    zh: "下载",
    ja: "ダウンロード",
  },
  english: {
    en: "English",
    zh: "英文",
    ja: "英語",
  },
  chinese: {
    en: "Chinese",
    zh: "中文",
    ja: "中国語",
  },
  bilingual: {
    en: "Bilingual",
    zh: "双语",
    ja: "バイリンガル",
  },
  jobDetails: {
    en: "Job Details",
    zh: "任务详情",
    ja: "ジョブ詳細",
  },
  allJobs: {
    en: "All Jobs",
    zh: "所有任务",
    ja: "すべてのジョブ",
  },
  noJobs: {
    en: "No transcription jobs yet",
    zh: "暂无转录任务",
    ja: "文字起こしジョブはまだありません",
  },
  createFirst: {
    en: "Create your first transcription job",
    zh: "创建您的第一个转录任务",
    ja: "最初の文字起こしジョブを作成",
  },
  backToHome: {
    en: "Back to Home",
    zh: "返回首页",
    ja: "ホームに戻る",
  },
  fileInfo: {
    en: "File Information",
    zh: "文件信息",
    ja: "ファイル情報",
  },
  originalFile: {
    en: "Original File",
    zh: "原始文件",
    ja: "元のファイル",
  },
  normalizedFile: {
    en: "Normalized Audio",
    zh: "转换后的音频",
    ja: "正規化された音声",
  },
  transcriptEnglish: {
    en: "English Transcript",
    zh: "英文转录",
    ja: "英語トランスクリプト",
  },
  transcriptChinese: {
    en: "Chinese Translation",
    zh: "中文翻译",
    ja: "中国語翻訳",
  },
  characters: {
    en: "characters",
    zh: "字符",
    ja: "文字",
  },
  segments: {
    en: "Segments",
    zh: "分段",
    ja: "セグメント",
  },
  pageNotFound: {
    en: "Page Not Found",
    zh: "页面未找到",
    ja: "ページが見つかりません",
  },
  languageEnglish: {
    en: "English",
    zh: "English",
    ja: "English",
  },
  languageChinese: {
    en: "中文",
    zh: "中文",
    ja: "中文",
  },
  languageJapanese: {
    en: "日本語",
    zh: "日本語",
    ja: "日本語",
  },
  error: {
    en: "Error",
    zh: "错误",
    ja: "エラー",
  },
  jobNotFound: {
    en: "Job not found",
    zh: "任务未找到",
    ja: "ジョブが見つかりません",
  },
  createdAt: {
    en: "Created",
    zh: "创建时间",
    ja: "作成日時",
  },
  finishedAt: {
    en: "Finished",
    zh: "完成时间",
    ja: "完了日時",
  },
  success: {
    en: "Success",
    zh: "成功",
    ja: "成功",
  },
  uploadSuccess: {
    en: "File uploaded successfully. Transcription started.",
    zh: "文件上传成功，转录已开始。",
    ja: "ファイルのアップロードに成功しました。文字起こしを開始しました。",
  },
  uploadFailed: {
    en: "Failed to upload file",
    zh: "文件上传失败",
    ja: "ファイルのアップロードに失敗しました",
  },
  invalidFileType: {
    en: "Invalid file type",
    zh: "无效的文件类型",
    ja: "無効なファイル形式",
  },
  invalidFileTypeDesc: {
    en: "Please upload an audio or video file (mp3, m4a, wav, flac, mp4)",
    zh: "请上传音频或视频文件（mp3、m4a、wav、flac、mp4）",
    ja: "音声または動画ファイルをアップロードしてください（mp3、m4a、wav、flac、mp4）",
  },
  remove: {
    en: "Remove",
    zh: "移除",
    ja: "削除",
  },
  browseFiles: {
    en: "Browse Files",
    zh: "浏览文件",
    ja: "ファイルを選択",
  },
  newJob: {
    en: "New",
    zh: "新建",
    ja: "新規",
  },
  retryStarted: {
    en: "Retry started",
    zh: "重试已开始",
    ja: "再試行を開始しました",
  },
  retryStartedDesc: {
    en: "The job has been queued for retry.",
    zh: "任务已加入重试队列。",
    ja: "ジョブが再試行キューに追加されました。",
  },
  retryFailed: {
    en: "Retry failed",
    zh: "重试失败",
    ja: "再試行に失敗しました",
  },
  copied: {
    en: "Copied",
    zh: "已复制",
    ja: "コピーしました",
  },
  copiedToClipboard: {
    en: "Text copied to clipboard",
    zh: "文本已复制到剪贴板",
    ja: "テキストをクリップボードにコピーしました",
  },
  copyFailed: {
    en: "Failed to copy",
    zh: "复制失败",
    ja: "コピーに失敗しました",
  },
  copyFailedDesc: {
    en: "Could not copy text to clipboard",
    zh: "无法复制到剪贴板",
    ja: "クリップボードにコピーできませんでした",
  },
  minutes: {
    en: "minutes",
    zh: "分钟",
    ja: "分",
  },
  featureSpeech: {
    en: "Speech Recognition",
    zh: "语音识别",
    ja: "音声認識",
  },
  featureSpeechDesc: {
    en: "Powered by Google Cloud Speech-to-Text with speaker diarization",
    zh: "由Google Cloud语音识别提供支持，带说话人分离功能",
    ja: "話者ダイアライゼーション付きのGoogle Cloud Speech-to-Textで動作",
  },
  featureTranslation: {
    en: "Translation",
    zh: "翻译",
    ja: "翻訳",
  },
  featureTranslationDesc: {
    en: "Automatic English to Chinese translation with segment alignment",
    zh: "自动英译中，支持段落对齐",
    ja: "セグメント整合した英語から中国語への自動翻訳",
  },
  featureMultiFormat: {
    en: "Multi-Format",
    zh: "多格式",
    ja: "マルチフォーマット",
  },
  featureMultiFormatDesc: {
    en: "Supports MP4 video, M4A, MP3, WAV, FLAC with auto conversion",
    zh: "支持MP4视频、M4A、MP3、WAV、FLAC，自动格式转换",
    ja: "MP4動画、M4A、MP3、WAV、FLACに対応、自動変換",
  },
  processingAudio: {
    en: "Processing your audio",
    zh: "正在处理您的音频",
    ja: "音声を処理しています",
  },
  convertingAudio: {
    en: "Converting audio format for transcription...",
    zh: "正在转换音频格式以进行转录...",
    ja: "文字起こしのために音声形式を変換しています...",
  },
  transcribingAudio: {
    en: "Transcribing audio to text...",
    zh: "正在将音频转录为文本...",
    ja: "音声をテキストに変換しています...",
  },
  translatingText: {
    en: "Translating to Chinese...",
    zh: "正在翻译为中文...",
    ja: "中国語に翻訳しています...",
  },
  waitingToStart: {
    en: "Waiting to start processing...",
    zh: "等待开始处理...",
    ja: "処理開始を待機しています...",
  },
  preparingTranslation: {
    en: "Transcription complete, preparing translation...",
    zh: "转录完成，正在准备翻译...",
    ja: "文字起こし完了、翻訳を準備しています...",
  },
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("language") as Language;
      if (saved && ["en", "zh", "ja"].includes(saved)) {
        return saved;
      }
    }
    return "en";
  });

  useEffect(() => {
    localStorage.setItem("language", language);
  }, [language]);

  const t = (key: string): string => {
    const translation = translations[key];
    if (!translation) {
      if (import.meta.env.DEV) {
        console.warn(`Missing translation for key: ${key}`);
      }
      return key;
    }
    return translation[language] || translation.en;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
