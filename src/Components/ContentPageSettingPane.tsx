import { ReactNode } from "react";
import { strings } from "../l8n";
import ToTopButton from "./ToTopButton";

export default function ContentPageSettingPane({ children }: { children?: ReactNode }) {
    return <div className="reader-tools" role="group" aria-label={strings.readerTools}>
        {children}
        <ToTopButton />
    </div>;
}
