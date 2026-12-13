export interface ErrorFallbackProps {
  error: unknown;
  reset: () => void;
}

type AppStatusPageRetryAction =
  | {
      onRetry: () => void;
      retryLabel: string;
    }
  | {
      onRetry?: never;
      retryLabel?: never;
    };

export type AppStatusPageProps = {
  description: string;
  homeLabel: string;
  statusCode?: string;
  title: string;
} & AppStatusPageRetryAction;
