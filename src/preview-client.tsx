import { hydrateRoot } from "react-dom/client";
import { PreviewRoot } from "./PreviewPage";

// 주문서 안에 끼워 열렸을 때는 머리글 · 바닥글을 숨김
if (new URLSearchParams(location.search).get("embed")) document.documentElement.dataset.embed = "1";
hydrateRoot(document.getElementById("root")!, <PreviewRoot />);
