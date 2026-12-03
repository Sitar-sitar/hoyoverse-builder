import TranslationFeedbackForm, { type FeedbackPagePath } from "@/components/TranslationFeedbackForm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { uiText } from "@/content/ui";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { MessageSquareWarning } from "lucide-react";
import React, { useState } from "react";

export type TranslationFeedbackModalProps = {
  pagePath: FeedbackPagePath;
  initialOriginalText?: string;
  triggerLabel?: string;
  triggerClassName?: string;
  triggerTestId?: string;
};

export default function TranslationFeedbackModal({
  pagePath,
  initialOriginalText,
  triggerLabel,
  triggerClassName,
  triggerTestId,
}: TranslationFeedbackModalProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-testid={triggerTestId ?? "translation-feedback-trigger"}
          className={cn(
            "detail-mono inline-flex min-h-9 items-center gap-1.5 border border-stone-300 bg-transparent px-2.5 py-1 text-[10px] text-stone-600 transition-colors hover:border-stone-700 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-stone-600 dark:text-stone-300 dark:hover:border-stone-300 dark:hover:text-stone-50",
            triggerClassName
          )}
        >
          <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{triggerLabel ?? uiText("ui.components_TranslationFeedbackForm_brand1.triggerLabel")}</span>
        </button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        data-testid="translation-feedback-modal"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{t("feedbackTitle")}</DialogTitle>
          <DialogDescription>
            {uiText("ui.components_TranslationFeedbackForm_brand1.modalDescription")}
          </DialogDescription>
        </DialogHeader>
        <TranslationFeedbackForm
          pagePath={pagePath}
          initialOriginalText={initialOriginalText}
          inModal
          onSubmitted={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
