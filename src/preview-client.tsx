import { hydrateRoot } from "react-dom/client";
import { PreviewRoot } from "./PreviewPage";

hydrateRoot(document.getElementById("root")!, <PreviewRoot />);
