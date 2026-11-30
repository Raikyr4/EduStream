import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/material-icons-outlined";
import "../styles.css";
import TransmitterApp from "./TransmitterApp";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <TransmitterApp />
  </React.StrictMode>,
);
