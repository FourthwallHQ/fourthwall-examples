// Errors include only the API's short error code, because the rest of a response can contain a credential.
async function readJson(response: Response, what: string, errorField: 'error' | 'code') {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const reason = typeof body?.[errorField] === 'string' ? ` (${body[errorField]})` : '';
    throw new Error(`Failed to get ${what}: HTTP ${response.status}${reason}`)
  }
  if (!body) {
    throw new Error(`Failed to get ${what}: the response is not valid JSON`)
  }
  return body;
}

export async function fourthwallOAuth(props: {
  appId: string,
  clientSecret: string,
  redirectUri: string,
  apiUrl: string,
  code: string,
}): Promise<Response> {
  const { appId, clientSecret, redirectUri, apiUrl, code } = props;

  const TOKEN_URL = `${apiUrl}/open-api/v1.0/platform/token`
  const formData = new URLSearchParams({
    client_id: appId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    scope: '',
    code,
  });

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData.toString(),
  });

  const data = await readJson(response, 'access token', 'error');
  const { access_token, expires_in } = data;

  // 2. Get basic shop info
  const shopIdResponse = await fetch(`${apiUrl}/open-api/v1.0/shops/current`, {
    headers: {
      'Authorization': `Bearer ${access_token}`,
    },
  });

  const shopId = await readJson(shopIdResponse, 'shop id', 'code');
  const { id: shop_id, domain } = shopId;

  const publicTokenResponse = await fetch(`${apiUrl}/open-api/v1.0/public-token`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${access_token}`,
    },
  });

  const { token } = await readJson(publicTokenResponse, 'public token', 'code');

  return new Response(JSON.stringify({
    shop_id,
    domain,
    public_token: token,
    expires_in,
    success: true,
  }), {
    status: 200,
  })
}
