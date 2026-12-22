import { headTag, useServerHead } from "@yasserzakywafaa/client-core/web/framework";
import { useSchemaOrg as useCoreSchemaOrg } from "@yasserzakywafaa/client-core/web";

/**
 * client-core's useSchemaOrg (JSON-LD in an effect), also reported to the
 * server render so the prerendered HTML ships with it.
 */
export const useSchemaOrg = (schema: object | null, id: string = "schema-org") => {
  useServerHead(
    typeof window === "undefined" && schema ? [headTag.jsonLd(id, schema)] : null,
  );
  useCoreSchemaOrg(schema, id);
};
