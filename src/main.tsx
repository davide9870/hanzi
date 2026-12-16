import { render } from "preact";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./components/components.css";
import "./app.css";
import { App } from "./App";
import { initZoom } from "./lib/zoom";

initZoom();

render(<App />, document.getElementById("app")!);
