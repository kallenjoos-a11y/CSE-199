using System.Security.Cryptography;
using Microsoft.AspNetCore.WebUtilities;

namespace BeThere.Services.Push;

/// <summary>
/// Makes a VAPID key pair: a P-256 elliptic-curve key, written as base64url
/// text the way browsers and push services expect it.
/// </summary>
public static class VapidKeyGenerator
{
    public static (string PublicKey, string PrivateKey) Generate()
    {
        using ECDsa key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        ECParameters parameters = key.ExportParameters(includePrivateParameters: true);

        // The public key is the uncompressed point: 0x04, then X, then Y.
        byte[] publicKey = [0x04, .. parameters.Q.X!, .. parameters.Q.Y!];

        return (
            WebEncoders.Base64UrlEncode(publicKey),
            WebEncoders.Base64UrlEncode(parameters.D!));
    }
}
