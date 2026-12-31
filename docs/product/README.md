# What a new webapp can do

This page says what the starter's users can do on the first day. It is for people who use or decide about an app made from it. A product rewrites this page for itself. Every pull request that changes what a user can see updates it. How it works is in [the other pages](../architecture.md).

## What it is

An app for **one organisation**, with its own data. It has a public part that needs no sign-in and, when switched on, a **staff area** at `/admin`. There are no customer spaces, plans or payments. The screens are in English and Slovenian, with a language switch.

## Who uses it

| Role | What they do |
| --- | --- |
| Visitor | Uses the public pages without signing in |
| Staff | Signs in to the staff area and works with what it shows |
| Administrator | Staff who also manages users, roles and sign-in |

## The public part

The starter ships one example: a list of items. Anyone can read it. Only signed-in staff with the permission can add, rename, tick as done or delete an item. A product replaces it with its own features.

## The staff area

It is off until it is switched on. A product with no staff pages removes it, and the example list is then read-only.

- **Sign in** with e-mail and password and, if set, a code from an authenticator app, or with a Microsoft or Google account when that is set up.
- **Join** by an invitation e-mail.
- **Summary:** how many items there are and how many are done.

| Page | What can be done | Who |
| --- | --- | --- |
| Users and invitations | Invite people and manage their accounts | Administrator |
| Roles and groups | Decide what each person may do | Administrator |
| Sessions | See who is signed in and end a session | Administrator |
| Sign-in policy | Require single sign-on | Administrator |
| Audit log | See who did what | Administrator |
| My account's security | Change the password, set the authenticator app, link a Microsoft or Google sign-in | Everyone signed in |
| Clients and contacts | Keep a register of people and companies, search it, edit it | Staff |
| Invoices and documents | List documents, make a draft, issue it, mark it paid and get its PDF. Slovenian tax rules are included | Staff |

**Partly built:** the customers and items that invoices use, and the issuer's details, cannot be added on a screen.

## In the background, with no screen yet

Files, notifications and webhooks are ready for a developer to use, but the starter shows no page for them. E-mail is sent once the environment has a mail service.
