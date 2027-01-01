import { APIInteraction, ManifestLatestVersion } from "@hiyocord/hiyocord-nexus-types";
import { ApplicationContext } from "../../application-context";
import { signRequest, type AlgorithmName } from "@hiyocord/hiyocord-nexus-core";

export const InteractionTransfer = (ctx: ApplicationContext) => {
  const getHeaders = (request: Request) => {
    let headers: Record<string, string> = {};
    request.headers.forEach((v,k) => headers[k] = v)
    return headers;
  }

  const transfer = async (manifest: ManifestLatestVersion, interaction: APIInteraction, request: Request) => {
    let headers = getHeaders(request);
    const body = await request.arrayBuffer();

    headers['Host'] = new URL(manifest.base_url).host

    // Sign request with Nexus private key
    const algorithm = ctx.getNexusSignatureAlgorithm() as AlgorithmName;
    const privateKey = ctx.getNexusPrivateKey();

    if (!privateKey) {
      throw new Error('NEXUS_PRIVATE_KEY is not configured');
    }

    const target = { method: request.method, url: manifest.base_url + "/interactions" };
    const signedHeaders = await signRequest(algorithm, privateKey, target, headers, body);
    const transferRequest = new Request(
      target.url,
      {
        method: target.method,
        headers: signedHeaders,
        body: body
      }
    )

    // 同じアカウントのサービスには、公開URLを経由せずに送信する
    const service = ctx.getServiceBinding?.(manifest.id);
    const response = await (service ? service.fetch(transferRequest) : fetch(transferRequest))
    if (response.ok) {
      return await response.json()
    } else {
      throw new Error();
    }
  }

  return {
    transfer
  }
}

