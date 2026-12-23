import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

const joinUrl = location.origin + location.pathname
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

export default function JoinCode() {
  const [image, setImage] = useState(null)
  useEffect(() => {
    QRCode.toDataURL(joinUrl, { width: 360, margin: 1 }).then(setImage)
  }, [])

  return (
    <section className="card join">
      {image && <img src={image} alt="QR code to join" />}
      <div>
        <h2>Join from your phone</h2>
        <p className="url">{joinUrl}</p>
        {local && (
          <p className="notice">Phones cannot open localhost. Open this page using your computer’s network address.</p>
        )}
      </div>
    </section>
  )
}
