#!/usr/bin/perl
# Builds the search-engine copy of the site. Run from the site folder with the preview server on:
#   perl tools/build.pl
# 1. lists every case study and article in app.js   2. renders them in headless Edge with the site's own code
# 3. pastes the result into the HTML files, and writes sitemap.xml, feed.xml and the structured data.
# 0. locks any plain video in assets/video so it can't be downloaded; the original moves to originals/ (never published).
use strict; use warnings; use Digest::SHA 'sha256_hex'; use File::Find; use File::Path 'make_path'; use File::Basename; use JSON::PP; use MIME::Base64; use Digest::MD5 'md5_hex'; use File::Temp 'tempdir'; use POSIX 'strftime';
my $HOST='http://localhost:8123/'; my $EDGE='/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
sub slurp { my $f=shift; open my $h,'<:raw',$f or die "$f: $!"; local $/; my $t=<$h>; $t =~ s/\r\n/\n/g; $t }
sub spit { my($f,$t)=@_; if(-e $f){ return 0 if slurp($f) eq $t } open my $h,'>:raw',$f or die "$f: $!"; print $h $t; 1 }
sub u8 { my $s=shift; utf8::encode($s) if utf8::is_utf8($s); $s }
sub h { my $s=u8(shift); $s =~ s/&/&amp;/g; $s =~ s/</&lt;/g; $s =~ s/>/&gt;/g; $s =~ s/"/&quot;/g; $s }

# moves the index of an mp4 to the front, so a film starts after the first small piece instead of a jump to the end
sub boxes { my($d,$at,$end)=@_; my @b; while ($at+8 <= $end) { my($l,$t)=unpack('Na4',substr($$d,$at,8)); $l=unpack('Q>',substr($$d,$at+8,8)) if $l==1; $l=$end-$at if $l==0; die 'bad mp4' if $l<8; push @b,[$t,$at,$l]; $at+=$l } @b }
sub shift_index { my($m,$at,$end,$by)=@_; for my $x (boxes($m,$at,$end)) { my($t,$p,$l)=@$x;
  if ($t =~ /^(?:trak|mdia|minf|stbl)$/) { shift_index($m,$p+8,$p+$l,$by) }
  elsif ($t eq 'stco') { my $n=unpack('N',substr($$m,$p+12,4)); substr($$m,$p+16,4*$n)=pack('N*',map { $_+$by } unpack('N*',substr($$m,$p+16,4*$n))) }
  elsif ($t eq 'co64') { my $n=unpack('N',substr($$m,$p+12,4)); substr($$m,$p+16,8*$n)=pack('Q>*',map { $_+$by } unpack('Q>*',substr($$m,$p+16,8*$n))) } } }
sub fast_start { my $f=shift; open my $h,'<:raw',$f or die "$f: $!"; local $/; my $d=<$h>; close $h; my @b=boxes(\$d,0,length $d);
  my ($mv)=grep { $_->[0] eq 'moov' } @b; my ($md)=grep { $_->[0] eq 'mdat' } @b; return $d if !$mv || !$md || $mv->[1] < $md->[1];
  my $m=substr($d,$mv->[1],$mv->[2]); shift_index(\$m,8,length $m,length $m);
  my $out=substr($d,0,$md->[1]).$m.substr($d,$md->[1],$mv->[1]-$md->[1]).substr($d,$mv->[1]+$mv->[2]); die "size $f" unless length $out == length $d; $out }

my ($key)=slurp('assets/js/vid-core.js') =~ /KEY = '([0-9a-f]{32})'/ or die 'video key missing'; my @raw;
find({ no_chdir=>1, wanted=>sub { push @raw,$_ if -f && /\.(?:mp4|m4v|mov|webm|ogg)$/i } },'assets/video');
for my $f (@raw) { my $iv=substr(sha256_hex(basename($f)),0,16).('0' x 16); my $o="originals/$f"; make_path(dirname($o));
  { open my $h,'>:raw',"$f.tmp" or die "$f.tmp: $!"; print $h ($f =~ /\.(?:mp4|m4v|mov)$/i ? fast_start($f) : do { open my $r,'<:raw',$f or die $!; local $/; <$r> }); close $h or die $! }
  system('openssl','enc','-aes-128-ctr','-K',$key,'-iv',$iv,'-in',"$f.tmp",'-out',"$f.vid")==0 or die "lock $f"; unlink "$f.tmp"; -s $f == -s "$f.vid" or die "size $f";
  if (-e $o) { die "a different $o already exists" if `sha256sum < "$f"` ne `sha256sum < "$o"`; unlink $f } else { rename $f,$o or die "move $f: $!" } print "locked $f\n" }
for my $f (glob('content/*.json'),'index.html') { my $t=slurp($f); $t =~ s{(assets/video/[\w./-]+?\.(?:mp4|m4v|mov|webm|ogg))(?!\.vid|\w)}{-e "$1.vid" ? "$1.vid" : $1}ge; spit($f,$t) }

my @slugs = map { $_->{slug} } grep { $_->{slug} } @{decode_json(slurp('content/projects.json'))->{items}}, @{decode_json(slurp('content/blog.json'))->{posts}};
my $app=slurp('assets/js/app.js'); my $list=join ', ', map {"'".u8($_)."'"} @slugs;
$app =~ s{/\*PAGES\*/.*?/\*END\*/}{/*PAGES*/$list/*END*/}s or die 'PAGES marker missing'; spit('assets/js/app.js',$app);

my $prof=tempdir(CLEANUP=>1); my $win=`cygpath -w "$prof"`; chomp $win;
my $dom=`"$EDGE" --headless=new --disable-gpu --user-data-dir="$win" --virtual-time-budget=20000 --dump-dom "${HOST}tools/prerender.html" 2>/dev/null`;
$dom =~ /B64:([A-Za-z0-9+\/=]+):END/ or die "Prerender failed: ".substr($dom,0,600);
my $D=decode_json(decode_base64($1)); my $S=u8($D->{site}); my $today=strftime('%Y-%m-%d',localtime);

# version stamp so browsers pick up new css/js straight away
my %ver = map { $_ => substr(md5_hex(slurp($_)),0,8) } qw(assets/css/site.css assets/js/app.js assets/js/line-game.js);
sub finish { my($t,$file)=@_;
  for my $a (keys %ver) { $t =~ s{\Q$a\E(\?v=\w+)?"}{$a?v=$ver{$a}"}g }
  $t =~ s{((?:rel="canonical" href|property="og:(?:image|url)" content)=")https://[^/"]+/}{$1$S}g;
  my $co=h($D->{company}); $t =~ s{<span data-company>[^<]*</span>}{<span data-company>$co</span>}g;
  if (my $ld=$D->{ld}{$file}) { my $j=u8($ld); $j =~ s{</}{<\\/}g; $t =~ s{<!--ld-->.*?<!--/ld-->}{<!--ld--><script type="application/ld+json">$j</script><!--/ld-->}s }
  $t }
sub fill { my($t,$sel,$b)=@_; my $html=u8($b->{html});
  $t =~ s{(<div\b[^>]*?\b$sel[^>]*?)(?: data-v="[^"]*")?>(?:<!--pre-->.*?<!--/pre-->)?</div>}{$1 data-v="$b->{v}"><!--pre-->$html<!--/pre--></div>}s; $t }

my %og=('index.html'=>'home','services.html'=>'home','projects.html'=>'home','about.html'=>'home','contact.html'=>'home','blog.html'=>'insights','purpose.html'=>'purpose','inspector-challenge.html'=>'challenge');
my @top=('index.html','projects.html','services.html','purpose.html','inspector-challenge.html','about.html','blog.html','contact.html','404.html','privacy.html','project.html','post.html');
for my $f (@top) { my $t=slurp($f);
  $t=fill($t,qq{id="$_"},$D->{blocks}{$_}) for grep { !/^(faq|stats)$/ } keys %{$D->{blocks}};
  $t=fill($t,qq{data-cms="$_"},$D->{blocks}{$_}) for qw(faq stats);
  if ($og{$f}) { my $o="${S}assets/img/og/$og{$f}.jpg"; $t =~ s{(<meta property="og:image" content=")[^"]*}{$1$o}; my $u=$S.($f eq 'index.html'?'':$f); $t =~ s{\n  <meta property="og:url"[^>]*>}{}; $t =~ s{(<meta property="og:image" )}{<meta property="og:url" content="$u">\n  $1}; $t =~ s{\n  <meta property="og:image:(?:width|height)"[^>]*>}{}g; $t =~ s{(<meta property="og:image" [^>]*>)}{$1\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">}; }
  spit($f,finish($t,$f)); }

for my $p (@{$D->{pages}}) { my $t=slurp($p->{tpl}); my($ti,$de,$u)=(h($p->{title}),h($p->{desc}),$S.u8($p->{file})); my $o=u8($p->{og}); my $html=u8($p->{html}); my $slug=u8($p->{slug});
  $t =~ s{<title>.*?</title>}{<title>$ti</title>}; $t =~ s{(<meta name="description" content=")[^"]*}{$1$de}; $t =~ s{(<link rel="canonical" href=")[^"]*}{$1$u};
  $t =~ s{(<meta property="og:type" content=")[^"]*}{$1article}; $t =~ s{(<meta property="og:title" content=")[^"]*}{$1$ti}; $t =~ s{(<meta property="og:description" content=")[^"]*}{$1$de};
  $t =~ s{<meta property="og:image" [^>]*>}{<meta property="og:url" content="$u">\n  <meta property="og:image" content="$o">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">};
  $t =~ s{\n  <meta name="robots"[^>]*>}{}; $t =~ s{(  <link rel="alternate" type="application/rss)}{  <!--ld--><!--/ld-->\n$1};
  $t =~ s{<body}{<body data-slug="$slug" data-section="@{[$p->{host} eq 'case-study' ? 'projects' : 'blog']}"};
  $t =~ s{<div id="$p->{host}">.*?</section>\s*</div>}{<div id="$p->{host}" data-v="$p->{v}">$html</div>}s or die "host $p->{file}";
  spit(u8($p->{file}),finish($t,$p->{file})); print "page ",u8($p->{file}),"\n"; }

# sitemap: last change = last commit of the file, or today when it has uncommitted changes
sub lastmod { my $f=shift; my $dirty=`git -c safe.directory='*' status --porcelain -- "$f" 2>/dev/null`; return $today if $dirty; my $d=`git -c safe.directory='*' log -1 --format=%cs -- "$f" 2>/dev/null`; chomp $d; $d || $today }
my $x=qq{<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n};
$x.="  <url><loc>$S".($_ eq 'index.html'?'':$_)."</loc><lastmod>".lastmod($_)."</lastmod></url>\n" for grep { $og{$_} } @top;
for my $p (@{$D->{pages}}) { $x.="  <url><loc>$S".u8($p->{file})."</loc><lastmod>".lastmod(u8($p->{file}))."</lastmod>"; $x.="<image:image><image:loc>".h($_)."</image:loc></image:image>" for @{$p->{images}||[]};
  if (my $v=$p->{video}) { $x.="<video:video><video:thumbnail_loc>".h($v->{thumb})."</video:thumbnail_loc><video:title>".h($v->{title})."</video:title><video:description>".h($v->{desc})."</video:description><video:content_loc>".h($v->{src})."</video:content_loc><video:publication_date>$v->{date}</video:publication_date></video:video>" } $x.="</url>\n" }
spit('sitemap.xml',"$x</urlset>\n");
my $r=qq{<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>INVENTRA Insights</title><link>${S}blog.html</link><atom:link href="${S}feed.xml" rel="self" type="application/rss+xml"/><description>Articles from INVENTRA engineers on machines, automation and inspection.</description><language>en</language>\n};
$r.="<item><title>".h($_->{title})."</title><link>".h($_->{link})."</link><guid>".h($_->{link})."</guid><pubDate>$_->{date}</pubDate><description>".h($_->{desc})."</description></item>\n" for @{$D->{feed}};
spit('feed.xml',"$r</channel></rss>\n");
spit('robots.txt',"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /tools/\n\nSitemap: ${S}sitemap.xml\n");
print "done: ",scalar @{$D->{pages}}," pages, sitemap, feed\n";
