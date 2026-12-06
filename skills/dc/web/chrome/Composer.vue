<script setup lang="ts">
// 写标注的框：钉子先落在点的地方，框贴着钉子。Enter 存 · ⇧Enter 换行 · ⌘⏎ 存了就发 · Esc 不要 · 按到框外也存（不靠失焦：切去访达拖图会失焦）。
// 参考：⌘V 贴图或拖进来，存进服务的图缓存；贴 / 拖链接，字照留、同时交给服务取图或视频（网页读 og:image / og:video）；框关了才取回来的，照样记到那条上
import { ref, reactive, watch, nextTick, useTemplateRef, onMounted, onBeforeUnmount } from "vue";
import { S, DEL, GAP, answerCompose, setSkip, type Ref } from "../model.ts";
import Icon from "./Icon.vue";
const W = 320;
const text = ref(""), err = ref(""), drop = ref(false);
let imgs = reactive<Ref[]>([]);
const list = ref(imgs);
const cinEl = useTemplateRef<HTMLTextAreaElement>("cin");
const pos = ref({ left: 0, top: 0, origin: "0 0" });
watch(() => S.comp, (c) => {
  if (!c) return;
  imgs = reactive([...c.imgs]); list.value = imgs; err.value = "";
  text.value = c.text === "（见图）" ? "" : c.text;
  const left = c.x + 30 + W > innerWidth - GAP ? c.x - 12 - W : c.x + 30;   // 放在钉子右边，放不下就放左边
  const l = Math.max(GAP, left), t = Math.min(Math.max(GAP, c.y - 26), innerHeight - 170);
  pos.value = { left: l, top: t, origin: `${c.x - l}px ${c.y - t}px` };   // 从钉子尖那一点长出来、缩回去
  nextTick(() => { cinEl.value?.focus(); cinEl.value?.setSelectionRange(text.value.length, text.value.length); });
});
const answer = (v: Parameters<typeof answerCompose>[0]) => { cinEl.value?.blur(); answerCompose(v); };   // 先失焦：框退场时还拿着焦点，接着按的键会打进去
const kept = (send = false) => { const t = text.value.trim(); return t || imgs.length ? { text: t || "（见图）", imgs, send } : null; };
async function addRef(label: string, req: () => Promise<Response>) {
  const mine = imgs, ph: Ref = { pending: true, label, kind: "img", url: "", path: "" };
  mine.push(ph); err.value = "";
  const r = await req(), j = await r.json(), i = mine.indexOf(ph);
  if (r.ok) mine.splice(i, 1, j); else mine.splice(i, 1);
  if (!r.ok && mine === imgs) err.value = `${label}没取到：${j.error}`;
}
const imgFiles = (dt: DataTransfer | null) => [...(dt?.files ?? [])].filter((f) => f.type.startsWith("image/"));
const linksIn = (t: string) => [...new Set(t.match(/https?:\/\/[^\s<>"'，。、；）)】]+/g) ?? [])];
const addImgs = (fs: File[]) => fs.forEach((f) => addRef("图", () => fetch("/__dc/img", { method: "POST", headers: { "content-type": f.type }, body: f })));
const addLinks = (us: string[]) => us.forEach((u) => addRef("链接", () => fetch("/__dc/fetch", { method: "POST", body: u })));
function key(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return;
  e.stopPropagation();
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); answer(kept(true)); }
  else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); answer(kept()); }
  else if (e.key === "Escape") answer(null);
}
function paste(e: ClipboardEvent) {
  const fs = imgFiles(e.clipboardData);
  if (fs.length) { e.preventDefault(); return addImgs(fs); }
  addLinks(linksIn(e.clipboardData?.getData("text/plain") ?? ""));
}
function dropped(e: DragEvent) {
  drop.value = false;
  const fs = imgFiles(e.dataTransfer);
  fs.length ? addImgs(fs) : addLinks(linksIn(e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain") || ""));
}
const noLeave = (e: Event) => e.preventDefault();   // 拖到框外松手：浏览器会跳去打开那张图，整页没了
function outside(e: PointerEvent) {
  const p = e.composedPath() as Element[], hit = p.some((x) => x.classList?.contains("comp") || x.classList?.contains("lab-pin"));
  setSkip(!!S.comp && !hit);
  if (S.comp && !hit) answer(kept());
}
onMounted(() => { addEventListener("dragover", noLeave); addEventListener("drop", noLeave); addEventListener("pointerdown", outside, true); });
onBeforeUnmount(() => { removeEventListener("dragover", noLeave); removeEventListener("drop", noLeave); removeEventListener("pointerdown", outside, true); });
</script>
<template>
  <Transition name="pop"><i v-if="S.comp" class="tpin" :style="{ left: S.comp.x + 'px', top: S.comp.y + 'px' }">{{ S.comp.no }}</i></Transition>
  <Transition name="pop">
    <form v-if="S.comp" class="isl comp" :class="{ drop }" :style="{ left: pos.left + 'px', top: pos.top + 'px', transformOrigin: pos.origin }"
      @submit.prevent @pointerdown="($event.target as Element).tagName !== 'TEXTAREA' && $event.preventDefault()"
      @dragover.prevent="drop = true" @dragleave="!($event.currentTarget as Element).contains($event.relatedTarget as Node) && (drop = false)" @drop.prevent="dropped">
      <div class="ch">
        <b class="badge">{{ S.comp.no }}</b><span>{{ S.comp.name || "这一块" }}</span>
        <button v-if="S.comp.edit" type="button" data-del title="删掉这条" @click="answer(DEL)"><Icon k="x" :s="14" /></button>
      </div>
      <textarea ref="cin" v-model="text" rows="2" placeholder="这里要怎么改" @keydown="key" @paste="paste"></textarea>
      <div v-if="list.length" class="ims">
        <figure v-for="(im, i) in list" :key="i" :class="{ ld: im.pending }" :title="im.src ?? ''">
          <template v-if="im.pending">取{{ im.label }}…</template>
          <template v-else>
            <video v-if="im.kind === 'video' && !im.poster" :src="im.url" muted preload="metadata"></video>
            <img v-else :src="im.kind === 'video' ? im.poster!.url : im.url" alt="">
            <i v-if="im.kind === 'video'"><Icon k="play" :s="11" /></i>
            <button type="button" title="去掉" @click="list.splice(i, 1)"><Icon k="x" :s="11" /></button>
          </template>
        </figure>
      </div>
      <p v-if="err" class="er">{{ err }}</p>
      <p>Enter 存 · ⌘⏎ 存了就发 · Esc 不要</p>
    </form>
  </Transition>
</template>
