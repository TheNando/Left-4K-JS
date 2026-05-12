const APP_ROOT = new URL('./app/', import.meta.url)

const CONTENT_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
])

const getContentType = (path: string) => {
  const lastDotIndex = path.lastIndexOf('.')

  if (lastDotIndex === -1) {
    return 'application/octet-stream'
  }

  return CONTENT_TYPES.get(path.slice(lastDotIndex)) ??
    'application/octet-stream'
}

const resolveAssetUrl = (pathname: string) => {
  const cleanPath = pathname === '/' ? '/index.html' : pathname
  const parts = cleanPath.split('/').filter(Boolean)

  if (parts.some((part) => part === '.' || part === '..')) {
    return null
  }

  return new URL(parts.join('/'), APP_ROOT)
}

const fetch = async (req: Request): Promise<Response> => {
  const { pathname } = new URL(req.url)
  const assetUrl = resolveAssetUrl(pathname)

  if (!assetUrl) {
    return new Response('Not found', { status: 404 })
  }

  try {
    const file = await Deno.readFile(assetUrl)

    return new Response(file, {
      headers: {
        'content-type': getContentType(
          pathname === '/' ? '/index.html' : pathname,
        ),
      },
    })
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      return new Response('Not found', { status: 404 })
    }

    console.error(error)
    return new Response('Internal server error', { status: 500 })
  }
}

export default { fetch }
