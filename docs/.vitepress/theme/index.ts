import DefaultTheme from "vitepress/theme";
import { h } from "vue";
import HomeInstallBar from "./HomeInstallBar.vue";
import HomeVideoShowcase from "./HomeVideoShowcase.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      "home-hero-actions-after": () => h(HomeInstallBar),
      "home-hero-after": () => h(HomeVideoShowcase),
    });
  },
};
