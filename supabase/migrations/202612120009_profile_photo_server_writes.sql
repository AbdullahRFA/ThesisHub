-- Profile photo paths must come only from the shared private upload pipeline.
revoke update (photo_url) on public.profiles from authenticated;
