import { pickAndUploadImage as pick, PermissionDenied } from "@dastras/core";

import { UPLOAD_URL } from "@/environment";
import { getSession } from "@/lib/apollo";

export { PermissionDenied };

export const pickAndUploadImage = () => pick({ uploadUrl: UPLOAD_URL, getToken: () => getSession().getAccessToken() });
