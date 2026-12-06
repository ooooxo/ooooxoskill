// 干什么：把台子界面（顶条、左栏、滑块、标注与发送、写标注的框）挂进自己的影子：只用 --lab-*，不读项目 token，长相不跟项目走。
// 怎么跑：引擎 mountChrome()。需要什么：Chrome.vue（服务编好，顺带导出它的样式 css）。
import { createApp, watchEffect } from "vue";
import Chrome, { css } from "./Chrome.vue";
import { S } from "../model.ts";

export function mountChrome() {
  const host = document.createElement("div");
  document.body.append(host);
  const sr = host.attachShadow({ mode: "open" });
  const st = document.createElement("style"), el = document.createElement("div");
  st.textContent = css;
  sr.append(st, el);
  watchEffect(() => { host.dataset.t = S.theme; });
  const app = createApp(Chrome);
  app.config.errorHandler = (e) => { console.error(e); ((window as any).__dcErrs ??= []).push(String((e as Error)?.stack ?? e)); };   // 台子自己的错：截图 / 测试读得到
  app.mount(el);
}
