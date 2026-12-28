import { MoonLoader } from "react-spinners";
import { currentDict } from "@/i18n/server";

/** Spinner centred in the screen under the header, shown while a page loads. */
export async function PageLoader() {
  const { t } = await currentDict();
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <MoonLoader color="#22211f" aria-hidden />
      <span className="sr">{t.loading}</span>
    </div>
  );
}
