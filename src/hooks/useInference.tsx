import { useState } from "react";
import { apiFetch } from "@/services/apiClient";
import { InferenceResult, InferenceState, Prediction, UseInferenceOptions } from "@/types/inference";

/** One detection from POST /api/v1/infer: the box is normalised to 0–1. */
interface ServicePrediction {
  class_label: string;
  confidence: number;
  bbox: { x_min: number; y_min: number; x_max: number; y_max: number };
}

/** The service's detections in the viewer's shape: box in percent of the image (x, y = top left). */
const toPredictions = (data: { predictions?: ServicePrediction[] }): Prediction[] =>
  (data.predictions ?? []).map((p, i) => ({
    id: `pred_${i}`,
    class: p.class_label,
    confidence: p.confidence,
    bbox: {
      x: p.bbox.x_min * 100,
      y: p.bbox.y_min * 100,
      width: (p.bbox.x_max - p.bbox.x_min) * 100,
      height: (p.bbox.y_max - p.bbox.y_min) * 100,
    },
  }));

/** The server's explanation ("deploy it first", …), else the HTTP status. */
const failure = async (res: Response): Promise<string> => {
  try {
    const body = await res.json();
    if (typeof body?.detail === 'string') return body.detail;
  } catch {
    /* not JSON */
  }
  return `Inference failed (${res.status})`;
};

export const useInference = ({ confidenceThreshold, maxDetections = 100 }: UseInferenceOptions) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<InferenceState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runInference = async ({
    file,
    selectedModel,
    comparisonModel,
  }: {
    file: File | null;
    selectedModel: { id: string; name: string; version_id?: string };
    comparisonModel?: { id: string; name: string; version_id?: string };
  }) => {
    if (!file || !selectedModel) {
      setError("Missing required data: file or model.");
      return;
    }

    // The version to run (the model's production version). The model's own id isn't a version.
    const primaryVersionId = selectedModel.version_id;
    if (!primaryVersionId) {
      setError("This model has no production version yet. Promote a trained version to production first.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProgress(0);

    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) {
          clearInterval(progressInterval);
          return 90;
        }
        return Math.min(prev + Math.random() * 20, 90);
      });
    }, 200);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const primaryResponse = await apiFetch(
        `/api/v1/infer/${primaryVersionId}?confidence_threshold=${confidenceThreshold}&max_detections=${maxDetections}`,
        { method: "POST", body: formData }
      );

      if (!primaryResponse.ok) {
        throw new Error(await failure(primaryResponse));
      }

      const primaryData = await primaryResponse.json();
      const primaryPredictions = toPredictions(primaryData);

      const primaryResults: InferenceResult = {
        model: selectedModel.name,
        detections: primaryPredictions.length,
        confidence: primaryPredictions[0]?.confidence ?? 0,
        processingTime: primaryData.inference_time_ms ?? 0,
        predictions: primaryPredictions,
      };

      let comparisonResults: InferenceResult | null = null;

      if (comparisonModel?.version_id) {
        const comparisonFormData = new FormData();
        comparisonFormData.append("file", file);

        const comparisonResponse = await apiFetch(
          `/api/v1/infer/${comparisonModel.version_id}?confidence_threshold=${confidenceThreshold}&max_detections=${maxDetections}`,
          { method: "POST", body: comparisonFormData }
        );

        if (comparisonResponse.ok) {
          const comparisonData = await comparisonResponse.json();
          const comparisonPredictions = toPredictions(comparisonData);

          comparisonResults = {
            model: comparisonModel.name,
            detections: comparisonPredictions.length,
            confidence: comparisonPredictions[0]?.confidence ?? 0,
            processingTime: comparisonData.inference_time_ms ?? 0,
            predictions: comparisonPredictions,
          };
        }
      }

      setResults({ primary: primaryResults, comparison: comparisonResults });
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsProcessing(false);
      clearInterval(progressInterval);
      setTimeout(() => setProgress(0), 1000);
    }
  };

  return { runInference, isProcessing, progress, results, error, setResults };
};
