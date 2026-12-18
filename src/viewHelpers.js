import { PRIORITIES, PRIORITY_LABELS, ROLE_LABELS, ROLES, STATUS_LABELS, STATUSES } from "./constants.js";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

export const viewHelpers = {
  STATUSES,
  PRIORITIES,
  ROLES,
  STATUS_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,

  formatDate: (date) => dateFormat.format(new Date(date)),

  pageUrl(base, filters, page) {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (key !== "page" && value !== undefined && value !== "") params.set(key, value);
    });
    if (page > 1) params.set("page", page);

    const query = params.toString();
    return query === "" ? base : `${base}?${query}`;
  },
};
