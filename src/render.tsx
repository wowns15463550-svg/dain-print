import { renderToString } from "react-dom/server";
import App from "./App";
import ServiceView, { TemplatesView } from "./ServicePage";
import { SERVICE_PAGES } from "./service-pages";
import { OrderRoot } from "./OrderPage";
import { MiniRoot } from "./MiniPage";
import { PreviewRoot } from "./PreviewPage";
import { SpineRoot } from "./SpinePage";

export function render() {
  return renderToString(<App />);
}

export const servicePages = SERVICE_PAGES;
export function renderService(slug: string) {
  const p = SERVICE_PAGES.find((x) => x.slug === slug)!;
  return renderToString(<ServiceView p={p} />);
}

export function renderTemplates() {
  return renderToString(<TemplatesView />);
}

export function renderOrder() {
  return renderToString(<OrderRoot />);
}

export function renderMini() {
  return renderToString(<MiniRoot />);
}

export function renderPreview() {
  return renderToString(<PreviewRoot />);
}

export function renderSpine() {
  return renderToString(<SpineRoot />);
}
