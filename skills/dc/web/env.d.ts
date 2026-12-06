// 干什么：给 tsc 看的声明——.vue 文件经服务编成模块，默认导出组件、另导出它的样式原文 css。
declare module "*.vue" {
  import type { Component } from "vue";
  const c: Component;
  export default c;
  export const css: string;
}
