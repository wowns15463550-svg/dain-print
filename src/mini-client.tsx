import { hydrateRoot } from "react-dom/client";
import { MiniRoot } from "./MiniPage";

hydrateRoot(document.getElementById("root")!, <MiniRoot />);
