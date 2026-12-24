import { t } from "@/i18n"

/** Why this can't be a group's name, by the server's rule: 1 to 64 characters, no slash, no leading #. */
export const badGroupName = (name: string) =>
  !name ? t("Give the group a name.") : [...name].length > 64 ? t("A group name is at most 64 characters.") : name.includes("/") ? t("A group name can't contain /.") : name.startsWith("#") ? t("A group name can't start with #.") : undefined
