import {Opening} from "../../../src/components/brand-opening";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./Activation";
import { CustomerDisplay } from "./components/CustomerDisplay";
import "./styles.css";
import "./register.css";
import "./display.css";
const display = (window as Window & { __OMZ_DISPLAY__?: string })
  .__OMZ_DISPLAY__;

if (display) document.documentElement.classList.remove("omz-boot");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {display ? <CustomerDisplay channel={display} /> : <><App /><Opening desktop/></>}
  </StrictMode>,
);
