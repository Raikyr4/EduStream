import { Toaster as Sonner } from "sonner";

const Toaster = (props) => (
  <Sonner
    theme="light"
    className="toaster group"
    icons={{
      success: (
        <span className="material-icons-outlined" aria-hidden="true">
          check_circle_outline
        </span>
      ),
      info: (
        <span className="material-icons-outlined" aria-hidden="true">
          info
        </span>
      ),
      warning: (
        <span className="material-icons-outlined" aria-hidden="true">
          warning
        </span>
      ),
      error: (
        <span className="material-icons-outlined" aria-hidden="true">
          error_outline
        </span>
      ),
      loading: (
        <span
          className="material-icons-outlined animate-spin"
          aria-hidden="true"
        >
          autorenew
        </span>
      ),
    }}
    style={{
      "--normal-bg": "var(--color-popover)",
      "--normal-text": "var(--color-popover-foreground)",
      "--normal-border": "var(--border)",
      "--border-radius": "var(--radius)",
    }}
    {...props}
  />
);

export { Toaster };
