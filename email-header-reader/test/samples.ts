/**
 * Headers written by hand after the formats that each receiver uses. No real email had them: the
 * names, the ids and the addresses are made up, and the public addresses are ones that RFC 5737
 * and RFC 3849 set aside for documents.
 */
export interface Sample {
  /** What the receiving server adds above the email that it was given. */
  above: string;
  /** What the sender wrote. */
  sender: string;
  /** What the receiving server adds below it. */
  below: string;
}

export function headerOf({ above, sender, below }: Sample): string {
  return `${above}${sender}${below}`;
}

const sender = `DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=example.com; s=mail;
\th=From:Subject:Date:To; bh=47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=;
\tb=AbCdEfGh==
Received: from app.example.com (app.example.com [192.0.2.10])
\tby mail.example.com (Postfix) with ESMTPSA id 4cVxYz1Q2wz1;
\tFri, 25 Dec 2026 10:11:10 +0000 (UTC)
From: "Example" <info@example.com>
To: person@example.net
Subject: Hello
Date: Fri, 25 Dec 2026 10:11:09 +0000
Message-ID: <1@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8
`;

export const gmail: Sample = {
  above: `Delivered-To: person@example.net
Received: by 2002:a05:6504:100:b0:1:2:3 with SMTP id a1csp100001lta;
        Fri, 25 Dec 2026 02:11:16 -0800 (PST)
X-Google-Smtp-Source: AbCdEfGh+IjKl/MnOp==
X-Received: by 2002:a05:600c:200:b0:1:2:4 with SMTP id b2-2002mr100002wma.1.1766657475000;
        Fri, 25 Dec 2026 02:11:15 -0800 (PST)
ARC-Seal: i=1; a=rsa-sha256; t=1766657475; cv=none;
        d=google.com; s=arc-20240605;
        b=AbCdEfGh==
ARC-Message-Signature: i=1; a=rsa-sha256; c=relaxed/relaxed; d=google.com; s=arc-20240605;
        h=mime-version:message-id:date:subject:to:from:dkim-signature;
        bh=47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=;
        b=AbCdEfGh==
ARC-Authentication-Results: i=1; mx.google.com;
       dkim=pass header.i=@example.com header.s=mail header.b=AbCdEfGh;
       spf=pass (google.com: domain of bounce@example.com designates 192.0.2.1 as permitted sender) smtp.mailfrom=bounce@example.com;
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=example.com
Return-Path: <bounce@example.com>
Received: from mail.example.com (mail.example.com. [192.0.2.1])
        by mx.google.com with ESMTPS id c3-20020a5d0300si100003wrb.1.2026.12.25.02.11.13
        for <person@example.net>
        (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384 bits=256/256);
        Fri, 25 Dec 2026 02:11:15 -0800 (PST)
Received-SPF: pass (google.com: domain of bounce@example.com designates 192.0.2.1 as permitted sender) client-ip=192.0.2.1;
Authentication-Results: mx.google.com;
       dkim=pass header.i=@example.com header.s=mail header.b=AbCdEfGh;
       spf=pass (google.com: domain of bounce@example.com designates 192.0.2.1 as permitted sender) smtp.mailfrom=bounce@example.com;
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=example.com
`,
  sender,
  below: '',
};

export const microsoft: Sample = {
  above: `Received: from AB1PR00MB0001.eurprd00.prod.outlook.com (2603:10a6:0:1::1)
 by DB1PR00MB0002.eurprd00.prod.outlook.com with HTTPS; Fri, 25 Dec 2026
 10:11:18 +0000
Received: from DU1PR00CA0003.eurprd00.prod.outlook.com (2603:10a6:0:2::2)
 by AB1PR00MB0001.eurprd00.prod.outlook.com (2603:10a6:0:1::1) with Microsoft
 SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id
 15.20.9000.1; Fri, 25 Dec 2026 10:11:16 +0000
Received: from DB1PEPF00000004.eurprd00.prod.outlook.com
 (2603:10a6:0:2:cafe::3) by DU1PR00CA0003.outlook.office365.com
 (2603:10a6:0:2::2) with Microsoft SMTP Server (version=TLS1_3,
 cipher=TLS_AES_256_GCM_SHA384) id 15.20.9000.1 via Frontend Transport; Fri,
 25 Dec 2026 10:11:16 +0000
Authentication-Results: spf=pass (sender IP is 192.0.2.1)
 smtp.mailfrom=example.com; dkim=pass (signature was verified)
 header.d=example.com;dmarc=pass action=none
 header.from=example.com;compauth=pass reason=100
Received-SPF: Pass (protection.outlook.com: domain of example.com designates
 192.0.2.1 as permitted sender) receiver=protection.outlook.com;
 client-ip=192.0.2.1; helo=mail.example.com; pr=C
Received: from mail.example.com (192.0.2.1) by
 DB1PEPF00000004.mail.protection.outlook.com (10.0.0.4) with Microsoft SMTP
 Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id 15.20.9000.1 via
 Frontend Transport; Fri, 25 Dec 2026 10:11:15 +0000
`,
  sender,
  below: `Return-Path: bounce@example.com
X-MS-Exchange-Organization-ExpirationStartTime: 25 Dec 2026 10:11:15.1234
 (UTC)
X-MS-Exchange-Organization-SCL: 1
X-Microsoft-Antispam: BCL:2;ARA:13230040|2092899012;
X-Forefront-Antispam-Report:
 CIP:192.0.2.1;CTRY:SE;LANG:en;SCL:1;SRV:;IPV:NLI;SFV:NSPM;H:mail.example.com;PTR:mail.example.com;CAT:NONE;SFS:(13230040)(2092899012);DIR:INB;
X-MS-Exchange-CrossTenant-Id: 00000000-0000-0000-0000-000000000000
X-Microsoft-Antispam-Mailbox-Delivery:
\tucf:0;jmr:0;auth:0;dest:I;ENG:(910001)(944506478);
X-Microsoft-Antispam-Message-Info: AbCdEfGh==
`,
};

/** An email from another customer of Microsoft's, whose own verdicts stand below the receiver's. */
export const microsoftToMicrosoft: Sample = {
  above: `Received: from AB1PR00MB0005.eurprd00.prod.exchangelabs.com (::1) by
 DB1PR00MB0006.eurprd00.prod.exchangelabs.com with HTTPS; Fri, 25 Dec 2026
 10:11:18 +0000
ARC-Seal: i=2; a=rsa-sha256; s=arcselector10001; d=microsoft.com; cv=pass;
 b=AbCdEfGh==
ARC-Authentication-Results: i=2; mx.microsoft.com 1; spf=pass (sender ip is
 192.0.2.1) smtp.rcpttodomain=example.net smtp.mailfrom=example.com; dmarc=pass
 (p=reject sp=reject pct=100) action=none header.from=example.com; dkim=pass
 (signature was verified) header.d=example.com; arc=pass (0 oda=1 ltdi=1
 spf=[1,1,smtp.mailfrom=example.com] dkim=[1,1,header.d=example.com]
 dmarc=[1,1,header.from=example.com])
Received: from DU1PR00CA0003.eurprd00.prod.outlook.com (2603:10a6:0:2::2)
 by AB1PR00MB0005.eurprd00.prod.exchangelabs.com (2603:10a6:0:1::1) with
 Microsoft SMTP Server (version=TLS1_2,
 cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id 15.21.300.8; Fri, 25 Dec 2026
 10:11:16 +0000
Received: from DB1PEPF00000004.eurprd00.prod.outlook.com
 (2603:10a6:0:2:cafe::3) by DU1PR00CA0003.outlook.office365.com
 (2603:10a6:0:2::2) with Microsoft SMTP Server (version=TLS1_3,
 cipher=TLS_AES_256_GCM_SHA384) id 15.21.300.8 via Frontend Transport; Fri, 25
 Dec 2026 10:11:15 +0000
Authentication-Results: spf=pass (sender IP is 192.0.2.1)
 smtp.mailfrom=example.com; dkim=pass (signature was verified)
 header.d=example.com;dmarc=pass action=none
 header.from=example.com;compauth=pass reason=100
Received-SPF: Pass (protection.outlook.com: domain of example.com designates
 192.0.2.1 as permitted sender) receiver=protection.outlook.com;
 client-ip=192.0.2.1; helo=EUR00-DB0-obe.outbound.protection.outlook.com; pr=C
Received: from EUR00-DB0-obe.outbound.protection.outlook.com (192.0.2.1) by
 DB1PEPF00000004.mail.protection.outlook.com (2603:10a6:0:2:cafe::3) with
 Microsoft SMTP Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id
 15.21.300.3 via Frontend Transport; Fri, 25 Dec 2026 10:11:14 +0000
`,
  sender: `ARC-Seal: i=1; a=rsa-sha256; s=arcselector10001; d=microsoft.com; cv=none;
 b=AbCdEfGh==
ARC-Authentication-Results: i=1; mx.microsoft.com 1; spf=none; dmarc=none;
 dkim=none; arc=none
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=example.com;
 s=selector1; h=From:Date:Subject:Message-ID:Content-Type:MIME-Version;
 bh=47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=; b=AbCdEfGh==
Received: from AB1PR00MB0001.eurprd00.prod.outlook.com (2603:10a6:0:1::1)
 by DB1PR00MB0002.eurprd00.prod.outlook.com (2603:10a6:0:2::2) with Microsoft
 SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id
 15.21.300.8; Fri, 25 Dec 2026 10:11:12 +0000
Received: from AB1PR00MB0001.eurprd00.prod.outlook.com ([fe80::1]) by
 AB1PR00MB0001.eurprd00.prod.outlook.com ([fe80::1%5]) with mapi id
 15.21.0300.007; Fri, 25 Dec 2026 10:11:11 +0000
From: Example <info@example.com>
To: "person@example.net" <person@example.net>
Subject: Hello
Date: Fri, 25 Dec 2026 10:11:10 +0000
Message-ID: <2@example.com>
Authentication-Results-Original: dkim=none (message not signed)
 header.d=none;dmarc=none action=none header.from=example.com;
X-Forefront-Antispam-Report-Untrusted: SCL:1;SFV:NSPM;DIR:OUT;
MIME-Version: 1.0
`,
  below: `Return-Path: info@example.com
X-MS-Exchange-Organization-SCL: 1
X-Microsoft-Antispam: BCL:0;ARA:13230040|2092899012;
X-Forefront-Antispam-Report:
 CIP:192.0.2.1;CTRY:SE;LANG:en;SCL:1;SRV:;IPV:NLI;SFV:NSPM;H:EUR00-DB0-obe.outbound.protection.outlook.com;PTR:mail.example.com;CAT:NONE;SFS:(13230040)(2092899012);DIR:INB;
X-Microsoft-Antispam-Mailbox-Delivery:
	ucf:0;jmr:0;auth:0;dest:I;ENG:(910001)(944506478);
`,
};

export const yahoo: Sample = {
  above: `Received: from 10.0.0.1
 by atlas1.free.mail.example1.yahoo.com pod-id NONE with HTTPS; Fri, 25 Dec 2026 10:11:17 +0000
Return-Path: <bounce@example.com>
X-Originating-Ip: [192.0.2.1]
Received-SPF: pass (domain of example.com designates 192.0.2.1 as permitted sender)
Authentication-Results: atlas1.free.mail.example1.yahoo.com;
 dkim=perm_fail header.i=@example.com header.s=mail;
 spf=pass smtp.mailfrom=example.com;
 dmarc=pass(p=REJECT) header.from=example.com;
X-Apparently-To: person@example.net; Fri, 25 Dec 2026 10:11:16 +0000
Received: from 192.0.2.1 (EHLO mail.example.com)
 by 10.0.0.2 with SMTPs
 (version=TLS1_3 cipher=TLS_AES_128_GCM_SHA256);
 Fri, 25 Dec 2026 10:11:15 +0000
`,
  sender,
  below: '',
};

/** Postfix with policyd-spf, whose field stands above, and with OpenDKIM and OpenDMARC below. */
export const postfix: Sample = {
  above: `Return-Path: <bounce@example.com>
Delivered-To: person@example.net
Received: from mx.example.net ([198.51.100.25])
\tby imap.example.net with LMTP
\tid AbCdEfGh
\tfor <person@example.net>; Fri, 25 Dec 2026 10:11:16 +0000
Received-SPF: Pass (mailfrom) identity=mailfrom; client-ip=192.0.2.1; helo=mail.example.com; envelope-from=bounce@example.com; receiver=mx.example.net
Received: from mail.example.com (mail.example.com [192.0.2.1])
\t(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits)
\t key-exchange x25519 server-signature ECDSA (P-256) server-digest SHA256)
\t(No client certificate requested)
\tby mx.example.net (Postfix) with ESMTPS id 4cVxYz1Q2wz9
\tfor <person@example.net>; Fri, 25 Dec 2026 10:11:15 +0000 (UTC)
Authentication-Results: mx.example.net; dmarc=pass (p=none dis=none) header.from=example.com
Authentication-Results: mx.example.net;
\tdkim=pass (2048-bit key; unprotected) header.d=example.com header.i=@example.com header.a=rsa-sha256 header.s=mail header.b=AbCdEfGh;
\tdkim-atps=neutral
`,
  sender,
  below: '',
};

/** cPanel's Exim, which scans with SpamAssassin and adds its fields at the end. */
export const exim: Sample = {
  above: `Return-Path: <bounce@example.com>
Delivered-To: person@example.net
Received: from mail.example.com ([192.0.2.1]:34567)
\tby mx.example.net with esmtps  (TLS1.3) tls TLS_AES_256_GCM_SHA384
\t(Exim 4.98)
\t(envelope-from <bounce@example.com>)
\tid 1tQabc-000000001Xy-2z
\tfor person@example.net;
\tFri, 25 Dec 2026 10:11:15 +0000
`,
  sender,
  below: `X-Spam-Status: No, score=0.8
X-Spam-Score: 8
X-Spam-Bar: /
X-Spam-Flag: NO
`,
};
