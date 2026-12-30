// English dictionary, keyed by the exact Indonesian source text. Split per area.
import { shell } from "./en/shell";
import { channels } from "./en/channels";
import { inbox } from "./en/inbox";
import { dashboard } from "./en/dashboard";
import { contacts } from "./en/contacts";
import { products } from "./en/products";
import { templates } from "./en/templates";
import { flows } from "./en/flows";
import { flowTemplates } from "./en/flowTemplates";
import { knowledge } from "./en/knowledge";
import { billing } from "./en/billing";
import { settings } from "./en/settings";
import { ai } from "./en/ai";
import { posts } from "./en/posts";
import { broadcasts } from "./en/broadcasts";
import { tutorial } from "./en/tutorial";

export const EN: Record<string, string> = {
  ...shell,
  ...channels,
  ...inbox,
  ...dashboard,
  ...contacts,
  ...products,
  ...templates,
  ...flows,
  ...flowTemplates,
  ...knowledge,
  ...billing,
  ...settings,
  ...ai,
  ...tutorial,
  ...posts,
  ...broadcasts,
};
