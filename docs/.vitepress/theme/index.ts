import DefaultTheme from "vitepress/theme";
import { h } from "vue";
import Meteors from "./Meteors.vue";
import InstallCommand from "./InstallCommand.vue";
import GitHubStar from "./GitHubStar.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { "layout-top": () => h(Meteors), "home-hero-image": () => h(InstallCommand), "nav-bar-content-after": () => h(GitHubStar) }),
};
