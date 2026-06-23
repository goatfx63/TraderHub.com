import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { useAppStore } from "./store";

// Inject JWT token into every generated API call automatically
setAuthTokenGetter(() => useAppStore.getState().token);

createRoot(document.getElementById("root")!).render(<App />);
