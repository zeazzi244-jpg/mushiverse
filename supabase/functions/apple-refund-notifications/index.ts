import { isAppleCoinProduct } from "../_shared/apple-coin-transaction-policy.mjs";
import { Buffer } from "node:buffer";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { X509Certificate } from "node:crypto";
import { Environment, SignedDataVerifier, VerificationException, VerificationStatus } from "npm:@apple/app-store-server-library@3.1.0";
import { APPLE_G3_ROOT_DER_BASE64 } from "../_shared/apple-production-coin-verifier.ts";

// Apple App Store Server Notifications V2. This endpoint is public because Apple
// cannot send a Supabase JWT. BOTH the outer JWS and the inner transaction JWS
// must validate cryptographically against the pinned Apple root before any DB write.
// No purchase, grant, wallet deduction, or card deletion happens here.
const response = (body: Record<string, unknown>, status=200) =>
  new Response(JSON.stringify(body), {status,headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store", "x-content-type-options":"nosniff"
  }});
// Apple Root CA - G2, DER-encoded; fingerprint is checked in regression tests.
const APPLE_G2_ROOT_DER_BASE64 = "MIIFkjCCA3qgAwIBAgIIAeDltYNno+AwDQYJKoZIhvcNAQEMBQAwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEcyMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxMDA5WhcNMzkwNDMwMTgxMDA5WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzIxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBANgREkhI2imKScUcx+xuM23+TfvgHN6sXuI2pyT5f1BrTM65MFQn5bPW7SXmMLYFN14UIhHF6Kob0vuy0gmVOKTvKkmMXT5xZgM4+xb1hYjkWpIMBDLyyED7Ul+f9sDx47pFoFDVEovy3d6RhiPw9bZyLgHaC/YuOQhfGaFjQQscp5TBhsRTL3b2CtcM0YM/GlMZ81fVJ3/8E7j4ko380yhDPLVoACVdJ2LT3VXdRCCQgzWTxb+4Gftr49wIQuavbfqeQMpOhYV4SbHXw8EwOTKrfl+q04tvny0aIWhwZ7Oj8ZhBbZF8+NfbqOdfIRqMM78xdLe40fTgIvS/cjTf94FNcX1RoeKz8NMoFnNvzcytN31O661A4T+B/fc9Cj6i8b0xlilZ3MIZgIxbdMYs0xBTJh0UT8TUgWY8h2czJxQI6bR3hDRSj4n4aJgXv8O7qhOTH11UL6jHfPsNFL4VPSQ08prcdUFmIrQB1guvkJ4M6mL4m1k8COKWNORj3rw31OsMiANDC1CvoDTdUE0V+1ok2Az6DGOeHwOx4e7hqkP0ZmUoNwIx7wHHHtHMn23KVDpA287PT0aLSmWaasZobNfMmRtHsHLDd4/E92GcdB/O/WuhwpyUgquUoue9G7q5cDmVF8Up8zlYNPXEpMZ7YLlmQ1A/bmH8DvmGqmAMQ0uVAgMBAAGjQjBAMB0GA1UdDgQWBBTEmRNsGAPCe8CjoA1/coB6HHcmjTAPBgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwIBBjANBgkqhkiG9w0BAQwFAAOCAgEAUabz4vS4PZO/Lc4Pu1vhVRROTtHlznldgX/+tvCHM/jvlOV+3Gp5pxy+8JS3ptEwnMgNCnWefZKVfhidfsJxaXwU6s+DDuQUQp50DhDNqxq6EWGBeNjxtUVAeKuowM77fWM3aPbn+6/Gw0vsHzYmE1SGlHKy6gLti23kDKaQwFd1z4xCfVzmMX3zybKSaUYOiPjjLUKyOKimGY3xn83uamW8GrAlvacp/fQ+onVJv57byfenHmOZ4VxG/5IFjPoeIPmGlFYl5bRXOJ3riGQUIUkhOb9iZqmxospvPyFgxYnURTbImHy99v6ZSYA7LNKmp4gDBDEZt7Y6YUX6yfIjyGNzv1aJMbDZfGKnexWoiIqrOEDCzBL/FePwN983csvMmOa/orz6JopxVtfnJBtIRD6e/J/JzBrsQzwBvDR4yGn1xuZW7AYJNpDrFEobXsmII9oDMJELuDY++ee1KG++P+w8j2Ud5cAeh6Squpj9kuNsJnfdBrRkBof0Tta6SqoWqPQFZ2aWuuJVecMsXUmPgEkrihLHdoBR37q9ZV0+N0djMenl9MU/S60EinpxLK8JQzcPqOMyT/RFtm2XNuyE9QoB6he7hY1Ck3DDUOUUi78/w0EP3SIEIwiKum1xRKtzCTrJ+VKACd+66eYWyi4uTLLT3OUEVLLUNIAytbwPF+E=";
const appId = 6826061606;
const bundleId = "com.rikuto.mushiverse";
const txId = /^\d{6,30}$/;
const accountId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Apple official SignedDataVerifier requires Node's X509Certificate raw,
// toString() and verify() methods. Some hosted Deno/Edge versions expose the
// class but throw ERR_NOT_IMPLEMENTED for these operations. Treat that as a
// retryable infrastructure failure, never as a valid or invalid Apple signature.
function supportsAppleCertificateVerification(der: Uint8Array) {
  try {
    const certificate=new X509Certificate(der);
    const pem=certificate.toString();
    const raw=certificate.raw;
    return typeof pem==="string" && pem.includes("BEGIN CERTIFICATE") &&
      raw?.byteLength>0 && certificate.verify(certificate.publicKey)===true;
  } catch {
    return false;
  }
}


function signedRefundPercentage(type: unknown, percentage: unknown): number | null {
  if (type === "REFUND_FULL") return percentage == null || percentage === 100000 ? 100000 : null;
  if (type !== "REFUND_PRORATED" && type != null) return null;
  if (typeof percentage !== "number" || !Number.isInteger(percentage) || percentage < 0 ||
      percentage > 100000 || (type === "REFUND_PRORATED" && percentage === 100000)) return null;
  return percentage;
}

async function readBounded(request: Request): Promise<string> {
  const declared=request.headers.get("content-length");
  if(declared!==null && (!/^(0|[1-9]\d*)$/.test(declared) || Number(declared)>50000))
    throw Error("invalid_content_length");
  const reader=request.body?.getReader();
  if(!reader)throw Error("invalid_body");
  const chunks: Uint8Array[]=[];let size=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>50000) {await reader.cancel();throw Error("request_too_large");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  if(declared!==null && size!==Number(declared)) throw Error("length_mismatch");
  const bytes=new Uint8Array(size);let pos=0;
  for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}
  return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}

// Non-authorizing diagnostics: only report trusted-root match and safe error
// categories. Never echo the untrusted JWS header, certificates or account data.
async function rootCategory(signedPayload: string) {
  try {
    const header=JSON.parse(atob(signedPayload.split(".")[0].replace(/-/g,"+").replace(/_/g,"/")));
    const chain=header?.x5c;
    if(!Array.isArray(chain) || chain.length!==3 || typeof chain[2]!=="string" ||
      chain[2].length>12000 || !/^[A-Za-z0-9+/=]+$/.test(chain[2])) return "chain_invalid";
    const der=Uint8Array.from(atob(chain[2]),c=>c.charCodeAt(0));
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",der));
    const hash=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
    if(hash==="c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050")return "g2";
    if(hash==="63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179")return "g3";
    return "unrecognized";
  }catch{return "unreadable";}
}
function verificationCauseCategory(error: unknown) {
  if(!(error instanceof VerificationException))return "non_verification_error";
  const cause=error.cause;
  const name=cause && typeof cause==="object" && "name" in cause ? String(cause.name) : "";
  return ["TypeError","JsonWebTokenError","TokenExpiredError","NotBeforeError","Error"].includes(name) ? name : "no_known_cause";
}

// Route only a possible TEST. Decoding is never authorization.
// The authenticated Node verifier independently checks the signed values.
function possibleTestEnvironment(signedPayload: string) {
  try {
    const payload = JSON.parse(Buffer.from(signedPayload.split(".")[1], "base64url").toString("utf-8"));
    const data = payload.data;
    if (payload.notificationType !== "TEST" || data?.bundleId !== bundleId ||
        data.signedTransactionInfo || data.signedRenewalInfo) return null;
    if (data.environment === Environment.SANDBOX) return Environment.SANDBOX;
    if (data.environment === Environment.PRODUCTION && data.appAppleId === appId) return Environment.PRODUCTION;
    return null;
  } catch {
    return null;
  }
}

async function verifyIgnoredNotificationRemotely(signedPayload: string, endpoint: string, service: string, production: boolean, test: boolean) {
  try {
    const admin = createClient(endpoint, service);
    const {data: secret, error} = await admin.rpc(production
      ? "get_apple_production_verifier_secret" : "get_apple_sandbox_verifier_secret");
    if (error || typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret)) return 503;
    const environment = production ? "production" : "sandbox";
    const purpose = test ? "test" : "notification";
    const url = `https://mushiverse-apple-sandbox-verifier.onrender.com/verify-${environment}-${purpose}`;
    const result = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: {"content-type": "application/json", authorization: "Bearer " + secret},
      body: JSON.stringify({signedPayload}),
      signal: AbortSignal.timeout(33000),
    });
    await result.body?.cancel();
    if (result.status === 204) return 200;
    return result.status === 422 ? 422 : 503;
  } catch {
    return 503;
  }
}

async function recordSandboxRefund(signedPayload: string, endpoint: string, service: string) {
  try {
    const admin = createClient(endpoint, service);
    const {data: secret, error} = await admin.rpc("get_apple_sandbox_verifier_secret");
    if (error || typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret))
      return response({error:"sandbox_refund_verifier_unavailable"},503);
    const result = await fetch("https://mushiverse-apple-sandbox-verifier.onrender.com/verify-sandbox-refund", {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(33000),
      headers:{"content-type":"application/json", authorization:"Bearer " + secret},
      body:JSON.stringify({signedPayload}),
    });
    if (result.status !== 200) {
      await result.body?.cancel();
      return result.status === 422
        ? response({error:"notification_verification_failed"},422)
        : response({error:"sandbox_refund_verifier_unavailable"},503);
    }
    const {verified: tx, notificationType, signedDate, refundEvidenceVersion} = await result.json();
    if (refundEvidenceVersion !== 1) return response({error:"sandbox_refund_verifier_unavailable"},503);
    const refunded = notificationType === "REFUND";
    if ((!refunded && notificationType !== "REFUND_REVERSED") ||
        tx?.environment !== "Sandbox" || tx.bundleId !== bundleId ||
        tx.productId !== "mushiverse.coins.100" || tx.type !== "Consumable" ||
        tx.quantity !== 1 || tx.inAppOwnershipType !== "PURCHASED" ||
        typeof tx.transactionId !== "string" || !txId.test(tx.transactionId) ||
        tx.originalTransactionId !== tx.transactionId ||
        typeof tx.appAccountToken !== "string" || !accountId.test(tx.appAccountToken) ||
        !Number.isSafeInteger(tx.purchaseDate) || tx.purchaseDate <= 0 ||
        !Number.isSafeInteger(signedDate) || signedDate < tx.purchaseDate || signedDate > Date.now()+300000 ||
        (refunded && (!Number.isSafeInteger(tx.revocationDate) ||
          tx.revocationDate < tx.purchaseDate || tx.revocationDate > signedDate))) {
      return response({error:"invalid_sandbox_refund"},422);
    }
    const percentage = refunded ? signedRefundPercentage(tx.revocationType,tx.revocationPercentage) : 0;
    if (percentage === null) return response({error:"refund_percentage_unavailable"},503);
    const {data: recorded, error: writeError} = await admin.rpc("apply_verified_apple_sandbox_coin_refund", {
      p_transaction_id:tx.transactionId,
      p_user_id:tx.appAccountToken,
      p_signed_at:new Date(signedDate).toISOString(),
      p_refunded:refunded,
      p_percentage:percentage,
    });
    if (writeError || recorded !== true) return response({error:"sandbox_refund_credit_not_matched"},503);
    console.info(refunded ? "Apple Sandbox refund signature verified and recorded" :
      "Apple Sandbox refund reversal signature verified and recorded");
    return response({ok:true,sandbox_disposition_recorded:true});
  } catch {
    return response({error:"sandbox_refund_verification_unavailable"},503);
  }
}

Deno.serve(async (request: Request) => {
  if(request.method!=="POST") return response({error:"method_not_allowed"},405);
  const endpoint=Deno.env.get("SUPABASE_URL");
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const configuredAppId=Deno.env.get("APPLE_IAP_APP_APPLE_ID");
  if(!endpoint||!service||(configuredAppId && configuredAppId!==String(appId)))
    return response({error:"unavailable"},503);
  let signedPayload: string;
  try {
    const parsed=JSON.parse(await readBounded(request));
    if(!parsed || typeof parsed!=="object" || Array.isArray(parsed) ||
      typeof parsed.signedPayload!=="string" || parsed.signedPayload.length>44000 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(parsed.signedPayload))
      return response({error:"invalid_notification"},400);
    signedPayload=parsed.signedPayload;
  } catch {return response({error:"invalid_notification"},400);}
  const testEnvironment = possibleTestEnvironment(signedPayload);
  if (testEnvironment) {
    const production = testEnvironment === Environment.PRODUCTION;
    const status = await verifyIgnoredNotificationRemotely(signedPayload, endpoint, service, production, true);
    if (status === 200) {
      console.info(production ? "Apple Production TEST signature verified" : "Apple Sandbox TEST signature verified");
      return response(production ? {ok:true,ignored:true} : {ok:true,ignored_sandbox:true});
    }
    return response({error:status === 503 ? "notification_verification_temporarily_unavailable" :
      "notification_verification_failed"}, status);
  }
  let routing;
  try { routing = JSON.parse(Buffer.from(signedPayload.split(".")[1], "base64url").toString("utf-8")); }
  catch { routing = null; }
  // Unverified metadata only chooses the signing verifier, never a wallet mutation.
  const refund = ["REFUND","REFUND_REVERSED"].includes(routing?.notificationType);
  if (refund && routing?.data?.environment === Environment.SANDBOX)
    return recordSandboxRefund(signedPayload, endpoint, service);

  try {
    const root=Buffer.from(APPLE_G3_ROOT_DER_BASE64,"base64");
    const g2Root=Buffer.from(APPLE_G2_ROOT_DER_BASE64,"base64");
    // Both Apple-published trust anchors are pinned. All OCSP and JWS checks remain enabled.
    const roots=[g2Root,root];
    // This check is NOT authentication. Only a working cryptographic runtime
    // is allowed to reach Apple's fully enabled JWS + OCSP verifier.
    let purchase;
    let disposition;
    let signedAt;
    if (!supportsAppleCertificateVerification(root)) {
      const environment = (routing?.data ?? routing?.summary ?? routing?.appData)?.environment;
      const production = environment === Environment.PRODUCTION;
      if (environment === Environment.SANDBOX || (production && !refund)) {
        const status = await verifyIgnoredNotificationRemotely(signedPayload, endpoint, service, production, false);
        if (status === 200) return response(production ? {ok:true,ignored:true} : {ok:true,ignored_sandbox:true});
        return response({error:status === 503 ? "notification_verification_temporarily_unavailable" :
          "notification_verification_failed"}, status);
      }
      const admin = createClient(endpoint, service);
      const {data: secret, error} = refund && routing?.data?.environment === Environment.PRODUCTION
        ? await admin.rpc("get_apple_production_verifier_secret") : {data:null,error:null};
      if (!error && typeof secret === "string" && /^[a-f0-9]{64}$/.test(secret)) {
        let result;
        try {
          result = await fetch("https://mushiverse-apple-sandbox-verifier.onrender.com/verify-production-refund", {
            method: "POST",
            redirect: "error",
            headers: {"content-type": "application/json", authorization: "Bearer " + secret},
            body: JSON.stringify({signedPayload}),
            signal: AbortSignal.timeout(33000),
          });
          if(result.status===200){
            const evidence=await result.json();
            if (evidence?.refundEvidenceVersion !== 1)
              return response({error:"production_refund_verifier_unavailable"},503);
            purchase=evidence?.verified;
            disposition=evidence?.notificationType;
            signedAt=evidence?.signedDate;
          }else await result.body?.cancel();
        } catch {
          return response({error:"notification_verification_temporarily_unavailable"},503);
        }
        if (result.status === 422) return response({error:"notification_verification_failed"},422);
      }
      if (!purchase) {
        console.warn("Apple notification verification runtime unsupported");
        return response({error:"apple_verifier_runtime_unsupported"},503);
      }
    } else {
      const verifier=new SignedDataVerifier(roots,true,Environment.PRODUCTION,bundleId,appId);
      let notification;
      try {
        notification=await verifier.verifyAndDecodeNotification(signedPayload);
      } catch (error) {
        // A temporary Apple OCSP/certificate-service outage must be retried.
        // Never treat it as proof that the signed notification is invalid.
        if(error instanceof VerificationException &&
           error.status===VerificationStatus.RETRYABLE_VERIFICATION_FAILURE)
          return response({error:"notification_verification_temporarily_unavailable"},503);
        // Apple can forward Sandbox notifications to the Production URL if no
        // separate Sandbox URL is configured. Authenticate Sandbox signatures
        // independently; never let test notifications touch a Production wallet.
        const sandboxVerifier=new SignedDataVerifier(roots,true,Environment.SANDBOX,bundleId);
        try {
          await sandboxVerifier.verifyAndDecodeNotification(signedPayload);
          return response({ok:true,ignored_sandbox:true});
        } catch (sandboxError) {
          if(sandboxError instanceof VerificationException &&
             sandboxError.status===VerificationStatus.RETRYABLE_VERIFICATION_FAILURE)
            return response({error:"notification_verification_temporarily_unavailable"},503);
          // Log only verification failure categories, never JWS, certificates,
          // transaction data, user identifiers or notification contents.
          const code = (e: unknown) => e instanceof VerificationException ? String(e.status) : "exception";
          console.warn("Apple notification verification categories", code(error), code(sandboxError), "root", await rootCategory(signedPayload), "causes", verificationCauseCategory(error), verificationCauseCategory(sandboxError));
          return response({error:"notification_verification_failed"},422);
        }
      }
      // A signed CONSUMPTION_REQUEST is only a refund request, not a confirmed
      // refund. REFUND_DECLINED is also never authorization to revoke coins.
      if(!["REFUND","REFUND_REVERSED"].includes(notification.notificationType ?? ""))
        return response({ok:true,ignored:true});
      disposition=notification.notificationType;
      signedAt=notification.signedDate;
      const data=notification.data;
      if(!data || data.bundleId!==bundleId ||
         data.environment!=="Production" || data.appAppleId!==appId ||
         typeof data.signedTransactionInfo!=="string")
        return response({error:"invalid_app_notification"},422);
      purchase=await verifier.verifyAndDecodeTransaction(data.signedTransactionInfo);
    }
    // Only verified outer notification metadata sets the disposition and ordering.
    const refunded=disposition==="REFUND";
    if((!refunded && disposition!=="REFUND_REVERSED") ||
       purchase.bundleId!==bundleId || purchase.environment!=="Production" ||
       !isAppleCoinProduct(purchase.productId) ||
       purchase.type!=="Consumable" || purchase.quantity!==1 ||
       purchase.inAppOwnershipType!=="PURCHASED" ||
       typeof purchase.transactionId!=="string" || !txId.test(purchase.transactionId) ||
       purchase.originalTransactionId!==purchase.transactionId ||
       typeof purchase.appAccountToken!=="string" || !accountId.test(purchase.appAccountToken) ||
       !Number.isSafeInteger(purchase.purchaseDate) || purchase.purchaseDate<=0 ||
       !Number.isSafeInteger(signedAt) || signedAt<purchase.purchaseDate || signedAt>Date.now()+300000 ||
       (refunded && (!Number.isSafeInteger(purchase.revocationDate) ||
         purchase.revocationDate<purchase.purchaseDate || purchase.revocationDate>signedAt)))
      return response({error:"invalid_refunded_transaction"},422);

    const percentage = refunded ? signedRefundPercentage(purchase.revocationType,purchase.revocationPercentage) : 0;
    const admin=createClient(endpoint,service);
    const verifiedDisposition={
      p_token:purchase.appAccountToken,
      p_product_id:purchase.productId,
      p_transaction_id:purchase.transactionId,
      p_purchase_date:new Date(purchase.purchaseDate).toISOString(),
      p_signed_at:new Date(signedAt).toISOString(),
      p_revocation_date:refunded?new Date(purchase.revocationDate).toISOString():null,
      p_refunded:refunded,
    };
    if (percentage === null) {
      // A signed REFUND with an omitted amount may be a legacy event.
      // Stop paid use without assuming a full refund or changing the wallet.
      if (purchase.revocationPercentage == null &&
          (purchase.revocationType == null || purchase.revocationType === "REFUND_PRORATED")) {
        const {data:held,error:holdError}=await admin.rpc("record_verified_apple_coin_disposition",verifiedDisposition);
        if(holdError || held!==true) return response({error:"refund_hold_unavailable"},503);
        console.warn("Apple Production refund amount unavailable; refund hold recorded");
      }
      return response({error:"refund_percentage_unavailable"},503);
    }
    const {data:recorded,error}=await admin.rpc("apply_verified_apple_coin_refund_and_recover_checkout",{
      ...verifiedDisposition,
      p_percentage:percentage,
    });
    if(error || recorded!==true) return response({error:"refund_hold_unavailable"},503);
    return response(refunded?{ok:true,refund_recorded:true}:{ok:true,refund_reversed:true});
  } catch (error) {
    // Retry transient Apple verifier failures, including nested signed
    // transactions, without acknowledging or modifying a wallet.
    if(error instanceof VerificationException &&
       error.status===VerificationStatus.RETRYABLE_VERIFICATION_FAILURE)
      return response({error:"notification_verification_temporarily_unavailable"},503);
    // Never log raw signed payloads, user IDs, certificate data or exceptions.
    console.warn("Apple notification signature or data rejected");
    return response({error:"notification_verification_failed"},422);
  }
});
