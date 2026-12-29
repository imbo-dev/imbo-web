import { t } from "@/i18n"

/** Why this can't be a group's name, by the server's rule: 1 to 64 characters, no slash, no leading #. */
export const badGroupName = (name: string) =>
  !name ? t("Enter a group name") : [...name].length > 64 ? t("64 characters max") : name.includes("/") ? t("Group names can’t contain /") : name.startsWith("#") ? t("Group names can’t start with #") : undefined
