import { ReactNode } from "react";
import { strings } from "../l8n";
import ToTopButton from "./ToTopButton";
import UserSettingsChanger from "./UserSettingsChanger";

export default function ContentPageSettingPane({ children }: { children?: ReactNode }) {
    return <div className="reader-tools" role="group" aria-label={strings.readerTools}>
        {children}
        <UserSettingsChanger />
        <ToTopButton />
    </div>;
}
