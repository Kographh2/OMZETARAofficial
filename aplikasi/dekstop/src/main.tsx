import logo from "../../../public/brand/omzetara-wordmark.svg";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./Activation";
import { CustomerDisplay } from "./components/CustomerDisplay";
import "./styles.css";
import "./register.css";
import "./display.css";
const display = (window as Window & { __OMZ_DISPLAY__?: string })
  .__OMZ_DISPLAY__;

if(!display&&!sessionStorage.getItem("intro-seen")){
 sessionStorage.setItem("intro-seen","1");
 const splash=document.createElement("div");
 splash.style.cssText="position:fixed;inset:0;display:grid;place-content:center;background:#f8faf7;z-index:2147483647;pointer-events:none";
 const word=document.createElement("img");
 word.src=logo;word.alt="OMZETARA";word.style.width="min(48vw,360px)";
 splash.append(word);document.body.append(splash);
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(!reduced)word.animate([{opacity:0,transform:"translateY(12px) scale(.94)"},{opacity:1,transform:"none"}],{duration:650,easing:"ease-out"});
 splash.animate([{opacity:1},{opacity:0}],{delay:reduced?350:1150,duration:reduced?1:320,fill:"forwards"}).onfinish=()=>splash.remove();
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {display ? <CustomerDisplay channel={display} /> : <App />}
  </StrictMode>,
);
