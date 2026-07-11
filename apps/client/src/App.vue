<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";

onLaunch(() => {
  // Session/consent bootstrap happens lazily on the pages that need it —
  // nothing to eagerly initialize here.
});
</script>

<style lang="scss">
page {
  background: $mx-paper;
  color: $mx-ink;
  font-family: "PingFang SC", "Noto Sans SC", "Source Han Sans SC", system-ui, sans-serif;
}
</style>
