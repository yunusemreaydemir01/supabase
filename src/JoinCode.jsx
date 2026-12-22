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
      {image && <img src={image} alt="Katılım QR kodu" />}
      <div>
        <h2>Telefonunuzdan katılın</h2>
        <p className="url">{joinUrl}</p>
        {local && (
          <p className="notice">Telefonlar localhost adresini açamaz. Bu sayfayı bilgisayarınızın ağ adresiyle açın.</p>
        )}
      </div>
    </section>
  )
}
