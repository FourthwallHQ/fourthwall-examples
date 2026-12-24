# Setup

1. Create a new app in Fourthwall: [Platform Apps Settings](https://my-shop.fourthwall.com/admin/dashboard/settings/platform-apps?redirect)
    - Make sure to set a proper redirect URI for the app in the OAuth tab of your app. Use `http://localhost:3000/oauth` for local development.
    - Add the `shop_read` scope in the Scopes tab. The app needs it to get the public token.
2. Set up a `.env.local` file in `examples/public-token` with the following variables:
    - `NEXT_PUBLIC_FOURTHWALL_APP_ID`: The client ID of the app you created in Fourthwall
    - `FOURTHWALL_APP_SECRET`: The secret of the app you created in Fourthwall (Obtain this from the OAuth tab)
    - `NEXT_PUBLIC_BASE_URL`: The base URL where you are running this app. You can just use `http://localhost:3000` for local development.
    - `NEXT_PUBLIC_FOURTHWALL_BASE_URL`: The base URL of the Fourthwall instance you are using. You should set this to `fourthwall.com`
3. From the root of the repo, install the dependencies, then build and start the app:

    ```bash
    pnpm install
    pnpm --filter public-token build
    pnpm --filter public-token start
    ```

4. Authorize the app: replace `<YOUR_CLIENT_ID>` in this URL with your app's client ID, then open it in your browser. Until your app has been reviewed, you can install it only on the shop that created it.

    ```
    https://my-shop.fourthwall.com/admin/platform-apps/<YOUR_CLIENT_ID>/connect?redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Foauth
    ```

5. After you authorize the app, it takes you to a page that shows **Connected**, your shop's domain and its public token.
