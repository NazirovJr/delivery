import React, { useState } from 'react'
import { Image } from 'react-native'
import { useCachedMediaUri } from '../utils/mediaCache'

export default function CachedImage({ source, ...props }) {
  const remoteUrl = source && typeof source === 'object' ? source.uri : null
  const cachedUri = useCachedMediaUri(remoteUrl, 'image')
  const [broken, setBroken] = useState(null)
  const displayUri = broken && broken === cachedUri ? remoteUrl : cachedUri

  const resolvedSource = !remoteUrl ? source : displayUri ? { ...source, uri: displayUri } : undefined

  const handleError = (event) => {
    if (displayUri?.startsWith('file://') && remoteUrl && displayUri !== remoteUrl) {
      setBroken(displayUri)
    }

    props?.onError?.(event)
  }

  return <Image {...props} source={resolvedSource} onError={handleError} />
}
